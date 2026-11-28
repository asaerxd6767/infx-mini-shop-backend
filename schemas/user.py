from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class NewUser(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)  # bcrypt ignores >72 bytes

    @field_validator("email")
    @classmethod
    def lower_email(cls, v):
        return v.lower()


class UserRead(BaseModel):
    id: int
    name: str
    email: str

    model_config = ConfigDict(from_attributes=True)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator("email")
    @classmethod
    def lower_email(cls, v):
        return v.lower()


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
