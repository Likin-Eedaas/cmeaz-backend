# CMEAZ Backend Starter

A Node.js + Express + MongoDB starter for the CMEAZ landing-page authentication flows shown in the supplied three-page design document.

## Included

- Doctor / Delegate registration and OTP sign-in
- Event Organizer registration and OTP sign-in
- One mobile account can hold more than one role
- JWT authentication
- Active-role switching
- Protected `/api/users/me` endpoint
- OTP hashing, expiry, and incorrect-attempt limit
- Development OTP returned in API response for local testing only
- Helmet, CORS, and basic API rate limiting

## 1. Requirements

Install:
- Node.js 20 or newer (LTS recommended)
- Visual Studio Code
- MongoDB Community Server running locally, or a MongoDB Atlas database

Check Node and npm:

```bash
node -v
npm -v
```

## 2. Install and configure

```bash
npm install
```

Copy `.env.example` to `.env` and update the secrets. On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Use long, random values for `JWT_SECRET` and `OTP_SECRET`. Do not commit `.env` to Git.

For local MongoDB, the example URI is:

```text
mongodb://127.0.0.1:27017/cmeaz
```

## 3. Run

```bash
npm run dev
```

Test:

```text
GET http://localhost:5000/api/health
```

Expected:

```json
{ "success": true, "message": "CMEAZ API is running" }
```

## 4. Authentication API

### Request OTP

`POST /api/auth/otp/request`

Doctor sign-up:

```json
{
  "mobile": "+919876543210",
  "role": "DOCTOR",
  "purpose": "SIGN_UP"
}
```

Doctor sign-in:

```json
{
  "mobile": "+919876543210",
  "role": "DOCTOR",
  "purpose": "SIGN_IN"
}
```

Organizer sign-up/sign-in uses `"role": "EVENT_ORGANIZER"`.

In development, the response includes `developmentOtp`. This is deliberately disabled in production.

### Verify OTP and create a Doctor account

`POST /api/auth/otp/verify`

```json
{
  "mobile": "+919876543210",
  "role": "DOCTOR",
  "purpose": "SIGN_UP",
  "otp": "123456",
  "profile": {
    "fullName": "Dr. Example Name",
    "designation": "Consultant",
    "email": "doctor@example.com",
    "specialty": "Pediatrics",
    "city": "Hyderabad",
    "medicalCouncil": "Telangana State Medical Council",
    "medicalCouncilNumber": "TSMC/12345",
    "isStudent": false
  }
}
```

For a student, set `"isStudent": true` and include `"collegeId"`.

### Verify OTP and create an Event Organizer account

`POST /api/auth/otp/verify`

```json
{
  "mobile": "+919876543210",
  "role": "EVENT_ORGANIZER",
  "purpose": "SIGN_UP",
  "otp": "123456",
  "profile": {
    "organizationName": "Example Medical Events",
    "contactName": "Example Contact",
    "designation": "Coordinator",
    "email": "organizer@example.com",
    "city": "Hyderabad"
  }
}
```

The organizer profile fields are starter assumptions because the supplied screenshot shows the organizer sign-in screen but does not show its registration form.

### Get current user

`GET /api/users/me`

Header:

```text
Authorization: Bearer YOUR_JWT_TOKEN
```

### Switch active role

`PATCH /api/users/active-role`

Header: `Authorization: Bearer YOUR_JWT_TOKEN`

Body:

```json
{ "role": "EVENT_ORGANIZER" }
```

The user must already have that role.

## 5. Important production work still required

This is a working local authentication foundation, not a production-ready deployment. Before launch:

1. Integrate an SMS OTP provider (for example, an approved Indian DLT-compliant provider). Never return OTP values in production.
2. Add OTP resend cooldowns and per-mobile/IP throttling.
3. Add email verification if required.
4. Define the actual Event Organizer registration fields with the product owner.
5. Add admin provisioning, audit logs, account approval and suspension workflows.
6. Add medical council verification against the appropriate official source or manual review. The current code stores the submitted values; it does not verify them.
7. Add event, venue, booking, payment, notification and file-upload modules as required by the full product.
8. Configure production secrets, HTTPS, database backups, monitoring and deployment.

## 6. Important implementation note

The screenshot's medical council fields are treated as submitted profile data. Do not display a "verified" badge until a real verification process has succeeded. Likewise, never allow a user to assign themselves the ADMIN role through public registration.
