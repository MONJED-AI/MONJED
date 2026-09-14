from copy import deepcopy
from datetime import datetime, timezone

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from database.connection import get_database



def get_volunteer_collection():

    db = get_database()

    return db["volunteers"]



def create_volunteer(data):
    if not isinstance(data, dict):
        raise TypeError("volunteer data must be a dictionary")
    document = deepcopy(data)
    volunteer_id = str(document.get("volunteer_id", "")).strip()
    if not volunteer_id:
        raise ValueError("volunteer_id is required")
    document["volunteer_id"] = volunteer_id
    document.setdefault("available", True)
    document.setdefault("created_at", datetime.now(timezone.utc))
    get_volunteer_collection().insert_one(document)
    return volunteer_id



def get_volunteer(volunteer_id):
    volunteer_id = str(volunteer_id or "").strip()
    if not volunteer_id:
        return None
    collection = get_volunteer_collection()

    return collection.find_one(
        {
            "volunteer_id": volunteer_id
        }
    )



def get_all_volunteers():
    return list(get_volunteer_collection().find().sort("created_at", -1))



def update_volunteer(
    volunteer_id,
    data
):

    volunteer_id = str(volunteer_id or "").strip()
    if not volunteer_id or not isinstance(data, dict) or not data:
        return 0
    updates = deepcopy(data)
    updates.pop("_id", None)
    updates.pop("volunteer_id", None)
    updates.pop("linked_user_id", None)
    updates["updated_at"] = datetime.now(timezone.utc)
    collection = get_volunteer_collection()

    result = collection.update_one(
        {
            "volunteer_id": volunteer_id
        },
        {
            "$set": updates
        }
    )

    return result.modified_count



def delete_volunteer(volunteer_id):

    collection = get_volunteer_collection()

    result = collection.delete_one(
        {
            "volunteer_id": volunteer_id
        }
    )

    return result.deleted_count


def claim_available_volunteer(volunteer_id: str) -> dict | None:
    """Atomically mark an available responder busy during assignment."""
    volunteer_id = str(volunteer_id or "").strip()
    if not volunteer_id:
        return None
    now = datetime.now(timezone.utc)
    return get_volunteer_collection().find_one_and_update(
        {"volunteer_id": volunteer_id, "available": True},
        {"$set": {"available": False, "updated_at": now}},
        return_document=ReturnDocument.AFTER,
    )


def release_volunteer(volunteer_id: str) -> dict | None:
    """Atomically make a responder available after completion or rollback."""
    volunteer_id = str(volunteer_id or "").strip()
    if not volunteer_id:
        return None
    now = datetime.now(timezone.utc)
    return get_volunteer_collection().find_one_and_update(
        {"volunteer_id": volunteer_id},
        {"$set": {"available": True, "updated_at": now}},
        return_document=ReturnDocument.AFTER,
    )


def get_volunteer_by_user(linked_user_id: str):
    linked_user_id = str(linked_user_id or "").strip()
    if not linked_user_id:
        return None
    return get_volunteer_collection().find_one({"linked_user_id": linked_user_id})


def ensure_volunteer_profile(data: dict):
    """Create one volunteer profile per user, safely under concurrent calls."""
    linked_user_id = str(data.get("linked_user_id", "")).strip()
    if not linked_user_id:
        raise ValueError("linked_user_id is required")
    existing = get_volunteer_by_user(linked_user_id)
    if existing:
        return existing
    try:
        create_volunteer(data)
    except DuplicateKeyError:
        existing = get_volunteer_by_user(linked_user_id)
        if existing:
            return existing
        raise
    return get_volunteer(data["volunteer_id"])
