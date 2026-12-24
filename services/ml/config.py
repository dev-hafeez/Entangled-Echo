import os
from dotenv import load_dotenv

# Look for .env in current dir, or project root
load_dotenv(os.path.join(os.path.dirname(__file__), '../../.env'))
load_dotenv()

LOCAL_STORAGE_DIR = os.getenv(
    "LOCAL_STORAGE_DIR",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "../../storage")),
)
ML_PORT = int(os.getenv("ML_PORT", "8001"))
ML_HOST = os.getenv("ML_HOST", "0.0.0.0")

