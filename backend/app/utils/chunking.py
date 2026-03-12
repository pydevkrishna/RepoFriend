import ast
import re
from dataclasses import dataclass
from pathlib import Path

from app.utils.file_filters import detect_language


MAX_CHUNK_CHARACTERS = 3_000
FALLBACK_CHUNK_LINES = 80
FALLBACK_OVERLAP_LINES = 12

STRUCTURAL_PATTERNS = [
    re.compile(r"^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\("),
    re.compile(r"^\s*(?:export\s+)?class\s+([A-Za-z_$][\w$]*)\b"),
    re.compile(r"^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>"),
    re.compile(r"^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?function\b"),
    re.compile(r"^\s*func\s+(?:\([^)]+\)\s*)?([A-Za-z_]\w*)\s*\("),
    re.compile(r"^\s*fn\s+([A-Za-z_]\w*)\s*\("),
    re.compile(
        r"^\s*(?:public|private|protected|static|final|internal|sealed|virtual|override|\s)+[\w<>\[\],?]+\s+([A-Za-z_]\w*)\s*\([^)]*\)\s*\{"
    ),
]

IGNORED_SYMBOL_NAMES = {"if", "for", "while", "switch", "catch"}


@dataclass(slots=True)
class CodeChunk:
    file_path: str
    language: str
    content: str
    function_name: str | None
    start_line: int
    end_line: int


def chunk_repository_file(repo_root: Path, file_path: Path) -> list[CodeChunk]:
    try:
        content = file_path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return []

    if not content.strip():
        return []

    relative_path = file_path.relative_to(repo_root).as_posix()
    language = detect_language(file_path)

    chunks: list[CodeChunk]
    if language == "python":
        chunks = _chunk_python_file(relative_path, language, content)
    elif language in {"javascript", "typescript", "java", "go", "rust", "csharp", "php", "cpp", "c"}:
        chunks = _chunk_brace_language(relative_path, language, content)
    else:
        chunks = []

    if not chunks:
        chunks = _chunk_fallback(relative_path, language, content, function_name=None)

    return _split_oversized_chunks(chunks)


def _chunk_python_file(file_path: str, language: str, content: str) -> list[CodeChunk]:
    lines = content.splitlines()
    chunks: list[CodeChunk] = []
    covered_lines: set[int] = set()

    try:
        tree = ast.parse(content)
    except SyntaxError:
        return []

    for node, qualified_name in _iter_python_symbols(tree):
        start_line = getattr(node, "lineno", None)
        end_line = getattr(node, "end_lineno", None)
        if start_line is None or end_line is None:
            continue

        block_text = "\n".join(lines[start_line - 1 : end_line]).strip()
        if not block_text:
            continue

        chunks.append(
            CodeChunk(
                file_path=file_path,
                language=language,
                content=block_text,
                function_name=qualified_name,
                start_line=start_line,
                end_line=end_line,
            )
        )
        covered_lines.update(range(start_line, end_line + 1))

    chunks.extend(_build_uncovered_chunks(file_path, language, lines, covered_lines))
    return chunks


def _iter_python_symbols(node: ast.AST, parent_names: list[str] | None = None):
    parent_names = parent_names or []
    for child in ast.iter_child_nodes(node):
        if isinstance(child, ast.ClassDef):
            class_name = ".".join(parent_names + [child.name])
            yield child, class_name
            yield from _iter_python_symbols(child, parent_names + [child.name])
        elif isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)):
            function_name = ".".join(parent_names + [child.name])
            yield child, function_name
            yield from _iter_python_symbols(child, parent_names + [child.name])
        else:
            yield from _iter_python_symbols(child, parent_names)


def _chunk_brace_language(file_path: str, language: str, content: str) -> list[CodeChunk]:
    lines = content.splitlines()
    chunks: list[CodeChunk] = []
    covered_lines: set[int] = set()
    index = 0

    while index < len(lines):
        symbol_name = _match_structural_symbol(lines[index])
        if symbol_name is None:
            index += 1
            continue

        end_index = _find_block_end(lines, index)
        if end_index < index:
            index += 1
            continue

        block_text = "\n".join(lines[index : end_index + 1]).strip()
        if block_text:
            chunks.append(
                CodeChunk(
                    file_path=file_path,
                    language=language,
                    content=block_text,
                    function_name=symbol_name,
                    start_line=index + 1,
                    end_line=end_index + 1,
                )
            )
            covered_lines.update(range(index + 1, end_index + 2))

        index = end_index + 1

    chunks.extend(_build_uncovered_chunks(file_path, language, lines, covered_lines))
    return chunks


def _match_structural_symbol(line: str) -> str | None:
    for pattern in STRUCTURAL_PATTERNS:
        match = pattern.match(line)
        if match:
            name = match.group(1)
            if name not in IGNORED_SYMBOL_NAMES:
                return name
    return None


def _find_block_end(lines: list[str], start_index: int) -> int:
    brace_balance = 0
    seen_opening_brace = False

    for index in range(start_index, len(lines)):
        line = lines[index]
        brace_balance += line.count("{")
        brace_balance -= line.count("}")

        if "{" in line:
            seen_opening_brace = True

        if seen_opening_brace and brace_balance <= 0:
            return index

        if not seen_opening_brace and line.rstrip().endswith(";"):
            return index

    return len(lines) - 1


def _build_uncovered_chunks(
    file_path: str,
    language: str,
    lines: list[str],
    covered_lines: set[int],
) -> list[CodeChunk]:
    uncovered_chunks: list[CodeChunk] = []
    start_index: int | None = None

    for zero_based_index, line in enumerate(lines):
        one_based_index = zero_based_index + 1
        is_covered = one_based_index in covered_lines
        is_meaningful = bool(line.strip())

        if not is_covered and is_meaningful and start_index is None:
            start_index = zero_based_index
        elif start_index is not None and (is_covered or not is_meaningful):
            uncovered_chunks.extend(
                _chunk_fallback(
                    file_path=file_path,
                    language=language,
                    content="\n".join(lines[start_index:zero_based_index]),
                    function_name="module",
                    line_offset=start_index,
                )
            )
            start_index = None

    if start_index is not None:
        uncovered_chunks.extend(
            _chunk_fallback(
                file_path=file_path,
                language=language,
                content="\n".join(lines[start_index:]),
                function_name="module",
                line_offset=start_index,
            )
        )

    return uncovered_chunks


def _chunk_fallback(
    file_path: str,
    language: str,
    content: str,
    function_name: str | None,
    line_offset: int = 0,
) -> list[CodeChunk]:
    lines = content.splitlines()
    if not lines:
        return []

    chunks: list[CodeChunk] = []
    start = 0
    while start < len(lines):
        end = min(start + FALLBACK_CHUNK_LINES, len(lines))
        chunk_lines = lines[start:end]
        chunk_text = "\n".join(chunk_lines).strip()
        if chunk_text:
            chunks.append(
                CodeChunk(
                    file_path=file_path,
                    language=language,
                    content=chunk_text,
                    function_name=function_name,
                    start_line=line_offset + start + 1,
                    end_line=line_offset + end,
                )
            )
        if end == len(lines):
            break
        start = max(end - FALLBACK_OVERLAP_LINES, start + 1)
    return chunks


def _split_oversized_chunks(chunks: list[CodeChunk]) -> list[CodeChunk]:
    normalized_chunks: list[CodeChunk] = []
    for chunk in chunks:
        if len(chunk.content) <= MAX_CHUNK_CHARACTERS:
            normalized_chunks.append(chunk)
            continue

        lines = chunk.content.splitlines()
        part_start = 0
        while part_start < len(lines):
            part_end = part_start
            current_size = 0
            while part_end < len(lines) and current_size + len(lines[part_end]) + 1 <= MAX_CHUNK_CHARACTERS:
                current_size += len(lines[part_end]) + 1
                part_end += 1

            if part_end == part_start:
                part_end += 1

            part_content = "\n".join(lines[part_start:part_end]).strip()
            if part_content:
                normalized_chunks.append(
                    CodeChunk(
                        file_path=chunk.file_path,
                        language=chunk.language,
                        content=part_content,
                        function_name=chunk.function_name,
                        start_line=chunk.start_line + part_start,
                        end_line=chunk.start_line + part_end - 1,
                    )
                )

            if part_end == len(lines):
                break

            part_start = max(part_end - 8, part_start + 1)

    return [chunk for chunk in normalized_chunks if chunk.content.strip()]

