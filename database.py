from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base

from config import DATABASE_URL

# pool_pre_ping drops dead connections instead of failing the first request.
engine = create_engine(DATABASE_URL, pool_pre_ping=True)
Base = declarative_base()
