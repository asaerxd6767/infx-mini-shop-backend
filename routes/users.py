from fastapi import APIRouter, Depends

from schemas.user import UserRead
from services import users
from services.auth import get_current_user_id

router = APIRouter(tags=["users"])


@router.get("/users", response_model=list[UserRead])
def get_users(_user_id: int = Depends(get_current_user_id)):
    return users.list_users()
