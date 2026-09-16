MONJED volunteer matching registration fix

Place files in the corresponding backend/app and frontend/src paths.
The supplied backend/app/routers/auth.py was based on the full project archive available in this conversation, not a newly uploaded current router. If you changed the router since that archive, MERGE only these changes into your latest router:
1. During POST /auth/register, save user['vehicle_type'] and user['capacity'] from the validated RegisterRequest for volunteers.
2. During POST /auth/verify-otp, replace the volunteer profile's hardcoded vehicle_type=None and capacity=1 with updated_user.get('vehicle_type') and updated_user.get('capacity', 1).

The supplied frontend/src/lib/auth.jsx is based on the last version generated in this conversation. MERGE its vehicle_type and capacity payload fields into your latest signupVolunteer function if you have edited this file since then.

Check GET /assistance/volunteers/me after OTP: skills, vehicle_type, and capacity must reflect the registration form. No changes are made to GPS behavior. Existing already-verified volunteers will retain their previously created profiles and need a separate correction/update route if they should gain transport matching.
