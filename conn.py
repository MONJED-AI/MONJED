from database.connection import connect_to_mongodb

try:
    db = connect_to_mongodb()
    db.command("ping")
    print(f"MongoDB connection successful! ({db.name})")
except Exception as e:
    print("MongoDB connection failed!")
    print(e)
