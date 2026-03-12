import os
from collections.abc import Iterator
from pathlib import Path


EXCLUDED_DIRECTORIES = {
    ".git",
    ".github",
    ".idea",
    ".next",
    ".turbo",
    ".venv",
    "__pycache__",
    "build",
    "coverage",
    "dist",
    "node_modules",
    "target",
    "venv",
}

EXCLUDED_FILENAMES = {
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lockb",
}

BINARY_EXTENSIONS = {
    ".7z",
    ".a",
    ".class",
    ".dll",
    ".dylib",
    ".exe",
    ".gif",
    ".gz",
    ".ico",
    ".jar",
    ".jpeg",
    ".jpg",
    ".lock",
    ".map",
    ".mp3",
    ".mp4",
    ".o",
    ".pdf",
    ".png",
    ".pyc",
    ".so",
    ".svg",
    ".tar",
    ".woff",
    ".woff2",
    ".zip",
}

LANGUAGE_BY_EXTENSION = {
    ".c": "c",
    ".cc": "cpp",
    ".cpp": "cpp",
    ".cs": "csharp",
    ".css": "css",
    ".go": "go",
    ".h": "c",
    ".hpp": "cpp",
    ".html": "html",
    ".java": "java",
    ".js": "javascript",
    ".json": "json",
    ".jsx": "javascript",
    ".kt": "kotlin",
    ".md": "markdown",
    ".php": "php",
    ".py": "python",
    ".rb": "ruby",
    ".rs": "rust",
    ".sh": "shell",
    ".sql": "sql",
    ".swift": "swift",
    ".toml": "toml",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".txt": "text",
    ".yaml": "yaml",
    ".yml": "yaml",
}

SPECIAL_FILENAMES = {
    "Dockerfile": "docker",
    "Makefile": "make",
}


def should_skip_directory(directory_name: str) -> bool:
    return directory_name in EXCLUDED_DIRECTORIES or directory_name.startswith(".cache")


def is_binary_file(file_path: Path) -> bool:
    if file_path.suffix.lower() in BINARY_EXTENSIONS:
        return True

    try:
        with file_path.open("rb") as handle:
            sample = handle.read(1024)
    except OSError:
        return True

    if not sample:
        return False

    return b"\x00" in sample


def should_skip_file(file_path: Path, max_file_size_bytes: int) -> bool:
    try:
        if not file_path.is_file():
            return True
        if file_path.name in EXCLUDED_FILENAMES:
            return True
        if file_path.name.endswith(".min.js"):
            return True
        if file_path.stat().st_size > max_file_size_bytes:
            return True
    except OSError:
        return True

    return is_binary_file(file_path)


def detect_language(file_path: Path) -> str:
    if file_path.name in SPECIAL_FILENAMES:
        return SPECIAL_FILENAMES[file_path.name]

    return LANGUAGE_BY_EXTENSION.get(file_path.suffix.lower(), "text")


def iter_repository_files(repo_root: Path, max_file_size_bytes: int) -> Iterator[Path]:
    for current_root, directories, filenames in os.walk(repo_root):
        directories[:] = [directory for directory in directories if not should_skip_directory(directory)]
        for filename in filenames:
            file_path = Path(current_root) / filename
            if should_skip_file(file_path, max_file_size_bytes=max_file_size_bytes):
                continue
            yield file_path
