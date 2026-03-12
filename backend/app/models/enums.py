from enum import Enum


class IndexingStatus(str, Enum):
    QUEUED = "queued"
    INDEXING = "indexing"
    COMPLETED = "completed"
    FAILED = "failed"

