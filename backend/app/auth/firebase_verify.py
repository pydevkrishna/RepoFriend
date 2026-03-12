import asyncio
import json
from pathlib import Path

import firebase_admin
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth, credentials

from app.config import get_settings
from app.models.schemas import AuthenticatedUser


security = HTTPBearer(auto_error=False)


def initialize_firebase() -> firebase_admin.App:
    try:
        return firebase_admin.get_app()
    except ValueError:
        pass

    settings = get_settings()
    firebase_credential = None

    if settings.firebase_credentials_json:
        raw_value = settings.firebase_credentials_json.strip()
        if raw_value:
            if raw_value.startswith("{"):
                firebase_credential = credentials.Certificate(json.loads(raw_value))
            else:
                firebase_credential = credentials.Certificate(str(Path(raw_value).expanduser()))
    elif settings.firebase_credentials_path:
        firebase_credential = credentials.Certificate(str(Path(settings.firebase_credentials_path).expanduser()))

    if firebase_credential:
        return firebase_admin.initialize_app(firebase_credential)

    return firebase_admin.initialize_app()


async def get_current_user(
    token: HTTPAuthorizationCredentials | None = Depends(security),
) -> AuthenticatedUser:
    if token is None or token.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header.",
        )

    initialize_firebase()

    try:
        decoded_token = await asyncio.to_thread(auth.verify_id_token, token.credentials)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Firebase token.",
        ) from exc

    return AuthenticatedUser(
        uid=decoded_token["uid"],
        email=decoded_token.get("email"),
        name=decoded_token.get("name"),
    )
