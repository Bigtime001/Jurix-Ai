import os
import httpx
import logging
import secrets
import hashlib
import hmac
import time

from pathlib import Path
from threading import Lock
from html import escape

from datetime import datetime, timedelta, timezone
from fastapi import Response, Request
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Depends
from pydantic import BaseModel, EmailStr, Field
from fastapi.middleware.cors import CORSMiddleware
from pwdlib import PasswordHash
from postgrest.exceptions import APIError
from conversations import create_conversation_router

from database import supabase


app = FastAPI(title="Jurix AI Backend")


# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://192.168.0.200:5173",
        "http://192.168.0.199:5173",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)


# Login configuration
SESSION_DURATION = 7 * 24 * 60 * 60
auth_lock = Lock()

# False for localhost development only.
# Set to True when deploying with HTTPS.
COOKIE_SECURE = False

password_hasher = PasswordHash.recommended()
DUMMY_PASSWORD_HASH = password_hasher.hash(
    secrets.token_urlsafe(32)
)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


def hash_session_token(token):
    return hashlib.sha256(
        token.encode()
    ).hexdigest()


# Login endpoint
@app.post("/login")
def login(request: LoginRequest, response: Response):
    with auth_lock:
        return login_locked(request, response)

def login_locked(request: LoginRequest, response: Response):
    email = normalize_email(request.email)

    try:
        result = (
            supabase.table("users")
            .select("id,name,email,password_hash")
            .eq("email", email)
            .limit(1)
            .execute()
        )

        user = result.data[0] if result.data else None

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database temporarily unavailable."
        )

    stored_hash = (
        user["password_hash"]
        if user
        else DUMMY_PASSWORD_HASH
    )

    password_correct = password_hasher.verify(
        request.password,
        stored_hash
    )

    if not user or not password_correct:
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password."
        )

    # Generate a secure session token
    session_token = secrets.token_urlsafe(32)

    expires_at = datetime.now(timezone.utc) + timedelta(
        seconds=SESSION_DURATION
    )

    try:
        supabase.table("sessions").insert({
            "user_id": user["id"],
            "token_hash": hash_session_token(session_token),
            "expires_at": expires_at.isoformat()
        }).execute()

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to create login session."
        )

    # Store session in an HttpOnly cookie
    response.set_cookie(
        key="jurix_session",
        value=session_token,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=SESSION_DURATION,
        path="/"
    )

    return {
        "message": "Login successful!",
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"]
        }
    }


# Retrieve the currently logged-in user
@app.get("/me")
def current_user(request: Request):
    session_token = request.cookies.get("jurix_session")

    if not session_token:
        raise HTTPException(
            status_code=401,
            detail="Not logged in."
        )

    try:
        result = (
            supabase.table("sessions")
            .select("user_id,expires_at")
            .eq("token_hash", hash_session_token(session_token))
            .gt("expires_at", datetime.now(timezone.utc).isoformat())
            .limit(1)
            .execute()
        )

        session = result.data[0] if result.data else None

        if not session:
            raise HTTPException(
                status_code=401,
                detail="Session expired or invalid."
            )

        result = (
            supabase.table("users")
            .select("id,name,email")
            .eq("id", session["user_id"])
            .limit(1)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=401,
                detail="Account not found."
            )

        return {"user": result.data[0]}

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database temporarily unavailable."
        )

# Logout endpoint
@app.post("/logout")
def logout(request: Request, response: Response):
    session_token = request.cookies.get("jurix_session")

    if session_token:
        try:
            supabase.table("sessions").delete().eq(
                "token_hash",
                hash_session_token(session_token)
            ).execute()

        except Exception:
            raise HTTPException(
                status_code=503,
                detail="Unable to log out. Please try again."
            )

    response.delete_cookie(
        key="jurix_session",
        path="/",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax"
    )

    return {"message": "Logged out successfully."}


# Load environment variables
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=env_path)

BREVO_API_KEY = os.getenv("BREVO_API_KEY")
BREVO_SENDER_EMAIL = os.getenv("BREVO_SENDER_EMAIL")
BREVO_SENDER_NAME = os.getenv("BREVO_SENDER_NAME", "Jurix AI")


# Password hashing



# Temporary pending registration storage
verification_codes = {}
codes_lock = Lock()

OTP_SECRET = secrets.token_bytes(32)

CODE_EXPIRY = 600
RESEND_COOLDOWN = 90
MAX_ATTEMPTS = 5


# Request models
class SignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class EmailRequest(BaseModel):
    email: EmailStr
    registration_token: str = Field(
        pattern=r"^[A-Za-z0-9_-]{43}$"
    )


class VerifyRequest(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^[0-9]{6}$")
    registration_token: str = Field(
        pattern=r"^[A-Za-z0-9_-]{43}$"
    )


# Helper functions
def normalize_email(email):
    return str(email).strip().lower()


def hash_code(email, code):
    return hmac.new(
        OTP_SECRET,
        f"{email}:{code}".encode(),
        hashlib.sha256
    ).hexdigest()


def get_user(email):
    result = (
        supabase.table("users")
        .select("id")
        .eq("email", email)
        .limit(1)
        .execute()
    )

    return result.data[0] if result.data else None


# Verification email
def send_email(recipient, code, recovery=False):
    heading = "Reset your password" if recovery else "Verify your email address"
    intro = ("Enter the code below to reset your Jurix AI password." if recovery else "Welcome to Jurix AI! Enter the verification code below to confirm your email address and continue setting up your account.")
    if not BREVO_API_KEY or not BREVO_SENDER_EMAIL:
        logging.getLogger(__name__).error("Brevo credentials not configured")
        raise RuntimeError("Email credentials not configured")

    safe_code = escape(code)
    display_code = f"{safe_code[:3]} {safe_code[3:]}"

    # Plain-text fallback for email clients
    text_content = (
        f"{heading}\n\n"
        f"Your verification code is: {code}\n\n"
        "This code expires in 10 minutes.\n\n"
        "Never share this code with anyone.\n\n"
        "If you didn't request this, ignore this email.\n\n"
        "Jurix AI Team"
    )

    # Professional HTML email
    html_content = f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport"
            content="width=device-width, initial-scale=1">
      <title>{heading} | Jurix AI</title>
    </head>

    <body style="
      margin:0;
      padding:40px 15px;
      background-color:#edf3ef;
      font-family:Arial,Helvetica,sans-serif;
    ">

      <table role="presentation"
             cellpadding="0"
             cellspacing="0"
             border="0"
             width="100%"
             style="max-width:560px;
                    margin:0 auto;
                    background:#ffffff;
                    border-radius:16px;">

        <!-- HEADER -->
        <tr>
          <td align="center"
              style="
                background:#174b37;
                padding:35px 20px;
                border-radius:16px 16px 0 0;
              ">

            <h1 style="
              color:#ffffff;
              margin:0;
              font-size:30px;
              letter-spacing:-1px;
            ">
              &#9878; Jurix AI
            </h1>

            <p style="
              color:#c8ded1;
              font-size:11px;
              letter-spacing:2px;
              margin:12px 0 0;
            ">
              LEGAL INTELLIGENCE, REIMAGINED
            </p>

          </td>
        </tr>

        <!-- MAIN CONTENT -->
        <tr>
          <td style="padding:40px 30px;">

            <h2 style="
              color:#193c2d;
              font-size:25px;
              text-align:center;
              margin:0 0 18px;
            ">
              {heading}
            </h2>

            <p style="
              color:#52635b;
              font-size:15px;
              line-height:1.8;
              text-align:center;
              margin:0 0 30px;
            ">
              {intro}
            </p>

            <!-- VERIFICATION CODE -->
            <table role="presentation"
                   width="100%"
                   cellpadding="0"
                   cellspacing="0"
                   style="
                     background:#f0f5f1;
                     border-radius:12px;
                   ">

              <tr>
                <td align="center"
                    style="padding:30px 15px;">

                  <p style="
                    color:#63766b;
                    font-size:11px;
                    font-weight:bold;
                    letter-spacing:2px;
                    margin:0 0 15px;
                  ">
                    YOUR VERIFICATION CODE
                  </p>

                  <p style="
                    color:#174b37;
                    font-size:38px;
                    font-weight:bold;
                    letter-spacing:7px;
                    margin:0 0 15px;
                  ">
                    {display_code}
                  </p>

                  <p style="
                    color:#64786d;
                    font-size:13px;
                    margin:0;
                  ">
                    Expires in 10 minutes
                  </p>

                </td>
              </tr>
            </table>

            <!-- SECURITY NOTE -->
            <p style="
              color:#718078;
              font-size:12px;
              line-height:1.8;
              text-align:center;
              margin:30px 0 0;
            ">
              If you didn't request this code,
              you can safely ignore this email.
              Never share your verification code
              with anyone.
            </p>

          </td>
        </tr>

        <!-- FOOTER -->
        <tr>
          <td align="center"
              style="
                background:#f8faf8;
                border-top:1px solid #e5ebe6;
                padding:25px 20px;
                border-radius:0 0 16px 16px;
              ">

            <p style="
              color:#174b37;
              font-size:14px;
              font-weight:bold;
              margin:0 0 8px;
            ">
              Jurix AI
            </p>

            <p style="
              color:#849188;
              font-size:11px;
              margin:0 0 6px;
            ">
              &copy; 2026 Jurix AI.
              All rights reserved.
            </p>

            <p style="
              color:#849188;
              font-size:11px;
              margin:0;
            ">
              This is an automated security email.
            </p>

          </td>
        </tr>

      </table>
    </body>
    </html>
    """

    try:
        response = httpx.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={"api-key": BREVO_API_KEY, "accept": "application/json"},
            json={
                "sender": {"name": BREVO_SENDER_NAME, "email": BREVO_SENDER_EMAIL},
                "to": [{"email": recipient}],
                "subject": f"{heading} | Jurix AI",
                "htmlContent": html_content,
                "textContent": text_content,
            },
            timeout=15.0,
        )
    except httpx.RequestError as error:
        logging.getLogger(__name__).error("Brevo connection failed: %s", type(error).__name__)
        raise RuntimeError("Email provider unavailable") from error

    if response.status_code != 201:
        logging.getLogger(__name__).error("Brevo email rejected: HTTP %s", response.status_code)
        raise RuntimeError("Email provider rejected the request")


# Home endpoint
@app.get("/")
def home():
    return {
        "message": "Jurix AI backend is running!"
    }


# Signup endpoint
@app.post("/signup")
def signup(request: SignupRequest):
    email = normalize_email(request.email)
    name = request.name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Please enter your name."
        )

    # Check if the account already exists
    try:
        existing_user = get_user(email)

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database temporarily unavailable."
        )

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists."
        )

    now = time.time()

    with codes_lock:

        # Remove expired pending registrations
        expired = [
            key
            for key, record in verification_codes.items()
            if now > record["expires_at"]
        ]

        for key in expired:
            del verification_codes[key]

        existing = verification_codes.get(email)

        if existing and (
            now - existing["sent_at"] < RESEND_COOLDOWN
        ):
            raise HTTPException(
                status_code=429,
                detail="Please wait 90 seconds before trying again."
            )

        # Securely hash the password
        password_hash = password_hasher.hash(
            request.password
        )

        # Generate registration token and OTP
        registration_token = secrets.token_urlsafe(32)
        code = f"{secrets.randbelow(1000000):06d}"

        # Temporarily store registration details
        record = {
            "name": name,
            "password_hash": password_hash,
            "registration_token": registration_token,
            "hash": hash_code(email, code),
            "expires_at": now + CODE_EXPIRY,
            "sent_at": now,
            "attempts": 0
        }

        verification_codes[email] = record

    # Send verification email
    try:
        send_email(email, code)

    except Exception:
        with codes_lock:
            if verification_codes.get(email) is record:
                verification_codes.pop(email, None)

        raise HTTPException(
            status_code=502,
            detail="Unable to send verification email."
        )

    return {
        "message": "Verification code sent successfully!",
        "email": email,
        "registration_token": registration_token
    }


# Resend verification code
@app.post("/send-verification")
def resend_verification(request: EmailRequest):
    email = normalize_email(request.email)
    now = time.time()

    with codes_lock:
        record = verification_codes.get(email)

        # Validate pending registration
        if not record or not secrets.compare_digest(
            record["registration_token"],
            request.registration_token
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid registration. Please sign up again."
            )

        # Check expiration
        if now > record["expires_at"]:
            del verification_codes[email]

            raise HTTPException(
                status_code=400,
                detail="Registration expired. Please sign up again."
            )

        # Enforce resend cooldown
        if now - record["sent_at"] < RESEND_COOLDOWN:
            raise HTTPException(
                status_code=429,
                detail="Please wait 90 seconds before requesting another code."
            )

        # Generate a new verification code
        code = f"{secrets.randbelow(1000000):06d}"

        updated_record = {
            **record,
            "hash": hash_code(email, code),
            "expires_at": now + CODE_EXPIRY,
            "sent_at": now,
            "attempts": 0
        }

        verification_codes[email] = updated_record

    try:
        send_email(email, code)

    except Exception:
        with codes_lock:
            if verification_codes.get(email) is updated_record:
                verification_codes[email] = record

        raise HTTPException(
            status_code=502,
            detail="Unable to resend verification email."
        )

    return {
        "message": "Verification code resent successfully!",
        "email": email
    }


# Verify email and create account
@app.post("/verify-email")
def verify_email(request: VerifyRequest):
    email = normalize_email(request.email)
    now = time.time()

    with codes_lock:
        record = verification_codes.get(email)

        # Validate registration token
        if not record or not secrets.compare_digest(
            record["registration_token"],
            request.registration_token
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid registration. Please sign up again."
            )

        # Check verification code expiration
        if now > record["expires_at"]:
            del verification_codes[email]

            raise HTTPException(
                status_code=400,
                detail="Verification code has expired."
            )

        # Prevent excessive verification attempts
        if record["attempts"] >= MAX_ATTEMPTS:
            raise HTTPException(
                status_code=429,
                detail="Too many attempts. Request a new code."
            )

        submitted_hash = hash_code(
            email,
            request.code
        )

        # Validate verification code
        if not secrets.compare_digest(
            submitted_hash,
            record["hash"]
        ):
            record["attempts"] += 1

            raise HTTPException(
                status_code=400,
                detail="Incorrect verification code."
            )

        # Save verified account to Supabase
        try:
            supabase.table("users").insert({
                "name": record["name"],
                "email": email,
                "password_hash": record["password_hash"]
            }).execute()

        except APIError as error:
            if error.code == "23505":
                del verification_codes[email]

                raise HTTPException(
                    status_code=409,
                    detail="An account with this email already exists."
                )

            raise HTTPException(
                status_code=503,
                detail="Unable to create account. Please try again."
            )

        except Exception:
            raise HTTPException(
                status_code=503,
                detail="Database temporarily unavailable."
            )

        # Remove temporary registration data
        del verification_codes[email]

    return {
        "message": "Account created successfully!",
        "verified": True
    }

# Password recovery (single-process development storage)
reset_records = {}
reset_limits = {}
reset_lock = Lock()
RESET_MESSAGE = "If an account exists, a recovery code will be sent."

class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class VerifyResetRequest(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^[0-9]{6}$")
    recovery_token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")

class ResetPasswordRequest(BaseModel):
    email: EmailStr
    reset_token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    password: str = Field(min_length=8, max_length=128)


def recovery_limit(key, maximum, window, now):
    for k, (_, expiry) in list(reset_limits.items()):
        if expiry <= now:
            del reset_limits[k]
    count, expiry = reset_limits.get(key, (0, now + window))
    if count >= maximum:
        raise HTTPException(429, "Too many requests. Please try again later.")
    reset_limits[key] = (count + 1, expiry)


def recovery_hash(email, code):
    return hash_code("password-reset:" + email, code)


@app.post("/forgot-password")
def forgot_password(body: ForgotPasswordRequest, request: Request):
    email = normalize_email(body.email)
    now = time.time()
    ip = request.client.host if request.client else "unknown"
    with reset_lock:
        recovery_limit(("send-ip", ip), 20, 3600, now)
        for key, record in list(reset_records.items()):
            if record["expires_at"] <= now:
                del reset_records[key]
        previous = reset_records.get(email)
        if previous and now - previous["sent_at"] < RESEND_COOLDOWN:
            raise HTTPException(429, "Please wait 90 seconds before requesting another code.")
        recovery_limit(("send-email", email), 5, 3600, now)
        try:
            result = supabase.table("users").select("id,password_hash").eq("email", email).limit(1).execute()
            user = result.data[0] if result.data else None
        except Exception:
            raise HTTPException(503, "Database temporarily unavailable.")
        code = f"{secrets.randbelow(1000000):06d}"
        token = secrets.token_urlsafe(32)
        record = {"user": user, "code_hash": recovery_hash(email, code),
                  "recovery_hash": hash_session_token(token), "sent_at": now,
                  "expires_at": now + CODE_EXPIRY, "attempts": 0, "reset_hash": None}
        reset_records[email] = record
    if user:
        try:
            send_email(email, code, recovery=True)
        except Exception:
            # Keep the response generic even when email delivery fails.
            import logging
            logging.getLogger(__name__).warning("Recovery email delivery failed")
    return {"message": RESET_MESSAGE, "recovery_token": token}


@app.post("/verify-reset-code")
def verify_reset_code(body: VerifyResetRequest, request: Request):
    email = normalize_email(body.email)
    now = time.time()
    ip = request.client.host if request.client else "unknown"
    with reset_lock:
        recovery_limit(("verify-ip", ip), 60, 3600, now)
        recovery_limit(("verify-email", email), 15, 3600, now)
        record = reset_records.get(email)
        if (not record or record["expires_at"] <= now or record["reset_hash"]
                or not secrets.compare_digest(record["recovery_hash"], hash_session_token(body.recovery_token))):
            raise HTTPException(400, "Your recovery code has expired or is no longer valid. Please request a new code.")
        if record["attempts"] >= MAX_ATTEMPTS:
            raise HTTPException(429, "Too many attempts. Request a new code.")
        record["attempts"] += 1
        if not secrets.compare_digest(record["code_hash"], recovery_hash(email, body.code)) or not record["user"]:
            raise HTTPException(400, "Incorrect verification code.")
        token = secrets.token_urlsafe(32)
        record["reset_hash"] = hash_session_token(token)
        record["expires_at"] = now + CODE_EXPIRY
        return {"verified": True, "reset_token": token}


@app.post("/reset-password")
def reset_password(body: ResetPasswordRequest, request: Request, response: Response):
    email = normalize_email(body.email)
    now = time.time()
    ip = request.client.host if request.client else "unknown"
    with reset_lock:
        recovery_limit(("reset-ip", ip), 30, 3600, now)
        record = reset_records.get(email)
        if (not record or record["expires_at"] <= now or not record["reset_hash"]
                or not secrets.compare_digest(record["reset_hash"], hash_session_token(body.reset_token))):
            raise HTTPException(400, "Invalid or expired reset request.")
        user = record["user"]
        with auth_lock:
            try:
                result = supabase.rpc("jurix_reset_password", {
                    "p_user_id": user["id"], "p_old_hash": user["password_hash"],
                    "p_new_hash": password_hasher.hash(body.password)
                }).execute()
            except Exception:
                raise HTTPException(503, "Unable to reset password. Please try again.")
        del reset_records[email]
        if result.data is not True:
            raise HTTPException(400, "Recovery request is no longer valid.")
    response.delete_cookie("jurix_session", path="/", httponly=True, secure=COOKIE_SECURE, samesite="lax")
    return {"message": "Password reset successfully!", "reset": True}

class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


@app.patch("/me")
def update_profile(body: ProfileUpdate, account: dict = Depends(current_user)):
    name = body.name.strip()
    if not name:
        raise HTTPException(400, "Please enter your name.")
    try:
        result = supabase.table("users").update({"name": name}).eq("id", account["user"]["id"]).execute()
        if not result.data:
            raise ValueError("Account missing")
    except Exception:
        raise HTTPException(503, "Unable to update profile.")
    return {"user": {**account["user"], "name": name}}


@app.post("/change-password")
def change_password(body: PasswordChange, response: Response, account: dict = Depends(current_user)):
    user = account["user"]
    with reset_lock:
        recovery_limit(("change-password", user["id"]), 5, 900, time.time())
        with auth_lock:
            try:
                result = supabase.table("users").select("password_hash").eq("id", user["id"]).limit(1).execute()
                old_hash = result.data[0]["password_hash"]
                if not password_hasher.verify(body.current_password, old_hash):
                    raise HTTPException(400, "Current password is incorrect.")
                if body.current_password == body.new_password:
                    raise HTTPException(400, "Choose a different password.")
                result = supabase.rpc("jurix_reset_password", {"p_user_id": user["id"], "p_old_hash": old_hash, "p_new_hash": password_hasher.hash(body.new_password)}).execute()
                if result.data is not True:
                    raise HTTPException(409, "Password changed elsewhere. Please sign in again.")
            except HTTPException:
                raise
            except Exception:
                raise HTTPException(503, "Unable to change password.")
        reset_records.pop(user["email"], None)
    response.delete_cookie("jurix_session", path="/", httponly=True, secure=COOKIE_SECURE, samesite="lax")
    return {"changed": True}


app.include_router(create_conversation_router(current_user))
