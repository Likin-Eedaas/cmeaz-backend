# CMEAZ Backend Starter

A Node.js + Express + MongoDB starter for the CMEAZ landing-page authentication flows shown in the supplied three-page design document.

## Included

- Doctor / Delegate registration and OTP sign-in
- Event Organizer registration and OTP sign-in
- One mobile account can hold more than one role
- JWT authentication
- Active-role switching
- Protected `/api/users/me` endpoint
- OTP hashing and expiry
- Development OTP returned in API response for local testing only
- Helmet and CORS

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
Set `CONNECT_DB=true` when you want the server to connect to MongoDB. The example enables it, so make sure the local database is running before starting the API.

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

In development, the response includes `developmentOtp` and `expiresInSeconds`. OTP values are not created or returned outside development until a delivery provider is configured.

### Verify OTP for sign-in or sign-up

`POST /api/auth/otp/verify`

```json
{
  "mobile": "+919876543210",
  "role": "DOCTOR",
  "purpose": "SIGN_UP",
  "otp": "123456"
}
```

For sign-in, the response contains the access `token` and `user`. For sign-up, successful OTP verification returns a single-use `registrationToken` valid for 10 minutes; submit the user profile next. The older combined flow that also sends `profile` to this endpoint remains supported.

### Complete Doctor registration

`POST /api/auth/signup/complete`

```json
{
  "registrationToken": "TOKEN_FROM_OTP_VERIFICATION",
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

For a PG student or resident, set `"isStudent": true` and include `"collegeId"` as the image string received from the frontend (for example, a data URL). The backend stores it in `doctorProfile.collegeId`. The design makes designation and medical council registration optional for students. The response contains the access `token` and `user`.

The signup completion token expires after 10 minutes. Invalid profile data returns `400` and does not consume this token. A duplicate role returns `409`. OTP verification returns `400` for an incorrect or expired code.

### Complete Event Organizer registration

`POST /api/auth/signup/complete`

```json
{
  "registrationToken": "TOKEN_FROM_OTP_VERIFICATION",
  "profile": {
    "organizationName": "Hyderabad Neonatal Forum",
    "organizationType": "Medical society or association",
    "gstin": "36AABTH4471K1Z2",
    "pan": "AABTH4471K",
    "city": "Hyderabad",
    "fullName": "Dr. Suresh Kumar",
    "mobileNumber": "+919876543211",
    "designation": "Secretary",
    "email": "events@hnforum.org",
    "societyRegistration": "DATA_URL_OR_BASE64_STRING",
    "panCard": "DATA_URL_OR_BASE64_STRING",
    "cancelledCheque": "DATA_URL_OR_BASE64_STRING",
    "agreeToTerms": true
  }
}
```

The organizer registration profile fields are:

| Field | Requirement |
| --- | --- |
| `organizationName` | Required; 2-150 characters |
| `organizationType` | Required; 2-100 characters |
| `gstin` | Optional; up to 15 characters |
| `pan` | Required; valid 10-character PAN |
| `city` | Required; 2-100 characters |
| `fullName` | Required; 2-100 characters |
| `mobileNumber` | Required contact number in international format, e.g. `+919876543210` |
| `designation` | Optional; up to 100 characters |
| `email` | Required; valid email address |
| `societyRegistration` | Required document string (for example, a data URL or base64 string) |
| `panCard` | Required document string (for example, a data URL or base64 string) |
| `cancelledCheque` | Optional document string |
| `agreeToTerms` | Required; must be `true` |

The organizer's `mobile` is the OTP-verified account number from the sign-up request. It is saved as both `user.mobile` and `user.organizerProfile.mobile`. The separate `profile.mobileNumber` is the organizer's contact number. The JSON request body limit is 10 MB.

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
2. Add email verification if required.
3. Configure secure document storage and access controls before using registration document strings in production.
4. Add admin provisioning, audit logs, account approval and suspension workflows.
5. Add medical council verification against the appropriate official source or manual review. The current code stores the submitted values; it does not verify them.
6. Add event, venue, booking, payment, notification and file-upload modules as required by the full product.
7. Set `CONNECT_DB=true`, configure production secrets, HTTPS, database backups, monitoring and deployment.

`OTP_TTL_SECONDS` controls code expiry (30 seconds in `.env.example`), and `OTP_RESEND_COOLDOWN_SECONDS` controls when another code can be requested (60 seconds in `.env.example`). Development mode returns `developmentOtp`; other environments return `503` until an SMS provider is integrated, and do not create a code.

## 6. Important implementation note

The medical council fields are treated as submitted profile data. Profiles with a council number start with `medicalCouncilStatus: "UNVERIFIED"`; profiles without one (permitted for PG students/residents) use `"NOT_REQUIRED"`. Do not display a "verified" badge until a real verification process has succeeded. Likewise, never allow a user to assign themselves the ADMIN role through public registration.
