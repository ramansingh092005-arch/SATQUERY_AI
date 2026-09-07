import sqlite3
import os

db_path = os.path.join("..", "data", "satquery.db")
if not os.path.exists(db_path):
    db_path = os.path.join("data", "satquery.db")

print(f"Opening Database File: {os.path.abspath(db_path)}\n")

conn = sqlite3.connect(db_path)
cursor = conn.cursor()

# Get all tables
cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
tables = [r[0] for r in cursor.fetchall()]

print("================ TABLES IN DATABASE ================")
for t in tables:
    print(f" -> Table: {t}")

print("\n============ TABLE DEFINITION (`images`) ============")
cursor.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='images';")
create_sql = cursor.fetchone()
if create_sql:
    print(create_sql[0])

print("\n================= COLUMNS & TYPES =================")
cursor.execute("PRAGMA table_info(images);")
columns = cursor.fetchall()
header = f"{'CID':<4} | {'Column Name':<15} | {'Type':<12} | {'Nullable':<8} | {'PK':<4}"
print(header)
print("-" * len(header))
for col in columns:
    nullable = "YES" if col[3] == 0 else "NO"
    pk = "YES" if col[5] == 1 else "NO"
    print(f"{col[0]:<4} | {col[1]:<15} | {col[2]:<12} | {nullable:<8} | {pk:<4}")

# Count rows
cursor.execute("SELECT COUNT(*) FROM images;")
count = cursor.fetchone()[0]
print(f"\nTotal Records: {count}")

if count > 0:
    print("\n================== STORED RECORDS ==================")
    cursor.execute("SELECT id, filename, crs, width, height, band_count, created_at FROM images;")
    for row in cursor.fetchall():
        print(row)
else:
    print("\n(The database is currently clean and ready for new raster uploads)")

conn.close()
