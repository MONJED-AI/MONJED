from copy import deepcopy
from datetime import datetime, timezone

from database.connection import get_database


def get_reports_collection():

    db = get_database()

    return db["community_reports"]



def create_report(data):
    if not isinstance(data, dict):
        raise TypeError("report data must be a dictionary")
    document = deepcopy(data)
    report_id = str(document.get("report_id", "")).strip()
    if not report_id:
        raise ValueError("report_id is required")
    document["report_id"] = report_id
    document.setdefault("created_at", datetime.now(timezone.utc))
    document.setdefault("verified", False)
    document.setdefault("resolved", False)
    get_reports_collection().insert_one(document)
    return report_id



def get_report(report_id):
    report_id = str(report_id or "").strip()
    if not report_id:
        return None
    collection = get_reports_collection()

    return collection.find_one(
        {
            "report_id": report_id
        }
    )



def get_all_reports():
    return list(get_reports_collection().find().sort("created_at", -1))



def update_report(
    report_id,
    data
):

    report_id = str(report_id or "").strip()
    if not report_id or not isinstance(data, dict) or not data:
        return 0
    updates = deepcopy(data)
    updates.pop("_id", None)
    updates.pop("report_id", None)
    updates["updated_at"] = datetime.now(timezone.utc)
    collection = get_reports_collection()

    result = collection.update_one(
        {
            "report_id": report_id
        },
        {
            "$set": updates
        }
    )

    return result.modified_count



def delete_report(report_id):

    collection = get_reports_collection()

    result = collection.delete_one(
        {
            "report_id": report_id
        }
    )

    return result.deleted_count
