"""Async MongoDB client with persistent local mongomock fallback when MONGODB_URI is unset."""
import os
import threading
import motor.motor_asyncio
from bson import json_util
from app.config import settings

_client = None
_local_client = None
_local_lock = threading.Lock()
_LOCAL_STORE_PATH = os.path.abspath(
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".local_mongo.json")
)


def _load_local_db(client) -> None:
    if not os.path.exists(_LOCAL_STORE_PATH):
        return
    try:
        with open(_LOCAL_STORE_PATH, "r", encoding="utf-8") as f:
            raw = json_util.loads(f.read() or "{}")
        db = client[settings.mongodb_db_name]
        for col_name, docs in raw.items():
            if docs:
                db[col_name].insert_many(docs)
    except Exception as exc:
        print(f"Warning: failed to load local mongo store: {exc}")


def _save_local_db(client) -> None:
    with _local_lock:
        try:
            db = client[settings.mongodb_db_name]
            data = {name: list(db[name].find({})) for name in db.list_collection_names()}
            with open(_LOCAL_STORE_PATH, "w", encoding="utf-8") as f:
                f.write(json_util.dumps(data))
        except Exception as exc:
            print(f"Warning: failed to persist local mongo store: {exc}")


class _LocalAsyncCursor:
    def __init__(self, cursor):
        self._cursor = cursor

    def sort(self, key_or_list, direction=None):
        if direction is not None:
            self._cursor = self._cursor.sort(key_or_list, direction)
        else:
            self._cursor = self._cursor.sort(key_or_list)
        return self

    def skip(self, count: int):
        self._cursor = self._cursor.skip(count)
        return self

    def limit(self, count: int):
        self._cursor = self._cursor.limit(count)
        return self

    async def to_list(self, length=None):
        items = list(self._cursor)
        if length is not None:
            return items[:length]
        return items


class _LocalAsyncCollection:
    def __init__(self, col, root_client):
        self._col = col
        self._root = root_client

    async def find_one(self, filter_dict=None, *args, **kwargs):
        return self._col.find_one(filter_dict or {}, *args, **kwargs)

    def find(self, filter_dict=None, *args, **kwargs):
        return _LocalAsyncCursor(self._col.find(filter_dict or {}, *args, **kwargs))

    async def count_documents(self, filter_dict=None, **kwargs):
        return self._col.count_documents(filter_dict or {}, **kwargs)

    async def insert_one(self, doc, **kwargs):
        res = self._col.insert_one(doc, **kwargs)
        _save_local_db(self._root)
        return res

    async def update_one(self, filter_dict, update, upsert=False, **kwargs):
        res = self._col.update_one(filter_dict, update, upsert=upsert, **kwargs)
        _save_local_db(self._root)
        return res

    async def update_many(self, filter_dict, update, **kwargs):
        res = self._col.update_many(filter_dict, update, **kwargs)
        _save_local_db(self._root)
        return res

    async def delete_one(self, filter_dict, **kwargs):
        res = self._col.delete_one(filter_dict, **kwargs)
        _save_local_db(self._root)
        return res

    async def create_index(self, keys, **kwargs):
        return self._col.create_index(keys, **kwargs)


def _get_local_client():
    global _local_client
    if _local_client is None:
        import mongomock

        _local_client = mongomock.MongoClient()
        _load_local_db(_local_client)
    return _local_client


def get_mongo_client() -> motor.motor_asyncio.AsyncIOMotorClient:
    global _client
    if _client is None:
        _client = motor.motor_asyncio.AsyncIOMotorClient(
            settings.mongodb_uri,
            maxPoolSize=10,
            minPoolSize=2,
            maxIdleTimeMS=60000,
            connectTimeoutMS=5000,
            socketTimeoutMS=15000,
            serverSelectionTimeoutMS=5000,
        )
    return _client


def get_mongo_db():
    if not settings.mongodb_uri.strip():
        return _get_local_client()[settings.mongodb_db_name]
    client = get_mongo_client()
    return client[settings.mongodb_db_name]


async def get_collection(name: str):
    if not settings.mongodb_uri.strip():
        local_client = _get_local_client()
        return _LocalAsyncCollection(local_client[settings.mongodb_db_name][name], local_client)
    db = get_mongo_db()
    return db[name]
