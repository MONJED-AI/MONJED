from copy import deepcopy
from datetime import datetime, timezone

from pymongo import ReturnDocument

from database.connection import get_database


def get_assistance_requests_collection():

    db = get_database()

    return db["assistance_requests"]



def create_assistance_request(data):
    if not isinstance(data, dict):
        raise TypeError("assistance request data must be a dictionary")
    document = deepcopy(data)
    request_id = str(document.get("request_id", "")).strip()
    if not request_id:
        raise ValueError("request_id is required")
    document["request_id"] = request_id
    status = str(document.get("status", "pending")).strip().lower()
    if status != "pending":
        raise ValueError("new assistance requests must start as pending")
    document["status"] = status
    document.setdefault("created_at", datetime.now(timezone.utc))
    get_assistance_requests_collection().insert_one(document)
    return request_id



def get_assistance_request(request_id):
    request_id = str(request_id or "").strip()
    if not request_id:
        return None
    collection = get_assistance_requests_collection()

    return collection.find_one(
        {
            "request_id": request_id
        }
    )



def get_all_assistance_requests():
    return list(get_assistance_requests_collection().find().sort("created_at", -1))



def update_assistance_request(
    request_id,
    data
):

    request_id = str(request_id or "").strip()
    if not request_id or not isinstance(data, dict) or not data:
        return 0
    updates = deepcopy(data)
    updates.pop("_id", None)
    updates.pop("request_id", None)
    updates["updated_at"] = datetime.now(timezone.utc)
    collection = get_assistance_requests_collection()

    result = collection.update_one(
        {
            "request_id": request_id
        },
        {
            "$set": updates
        }
    )

    return result.modified_count



def delete_assistance_request(request_id):

    collection = get_assistance_requests_collection()

    result = collection.delete_one(
        {
            "request_id": request_id
        }
    )

    return result.deleted_count


def transition_assistance_request(
    request_id: str,
    *,
    expected_status: str,
    new_status: str,
    updates: dict | None = None,
) -> dict | None:
    """Atomically change lifecycle state and return the updated document."""
    allowed = {
        ("pending", "assigned"),
        ("assigned", "in_progress"),
        ("in_progress", "resolved"),
    }
    if (expected_status, new_status) not in allowed:
        raise ValueError("invalid assistance request state transition")
    request_id = str(request_id or "").strip()
    if not request_id:
        return None

    expected_status = str(expected_status or "").strip().lower()
    new_status = str(new_status or "").strip().lower()
    payload = deepcopy(updates or {})
    payload.pop("_id", None)
    payload.pop("request_id", None)
    payload.pop("status", None)
    payload["status"] = new_status
    payload["updated_at"] = datetime.now(timezone.utc)
    return get_assistance_requests_collection().find_one_and_update(
        {"request_id": request_id, "status": expected_status},
        {"$set": payload},
        return_document=ReturnDocument.AFTER,
    )
