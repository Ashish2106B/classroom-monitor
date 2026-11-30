## Demo Access

Use the following credentials to access the deployed demo application:

- **Email:** `ashish21bisht@gmail.com`
- **Password:** `8954Aari@`
- **Role:** ADMIN

### How to Access

1. Install the Classroom Monitor APK.
2. Open the application.
3. Log in using the credentials above.
4. Explore the dashboard, classrooms, training sessions, session details, and other features.

### Demo Environment

The application contains:
- 1 Demo Training Institute
- 3 Classrooms
- 10 Training Sessions
  - 4 Completed
  - 1 In Progress
  - 5 Scheduled

**Note:** Public registration is disabled. Use the demo admin account to access the application.


# Classroom Monitoring System for Skill Training Programmes

A monitoring system for analysing classroom images from skill-training sessions. The system will identify observable classroom conditions with computer vision, calculate transparent monitoring indicators, and help administrators identify institutions that may need further human review.

## Planned technology stack

- **Frontend:** React + Vite
- **Backend:** Node.js + Express
- **Database:** PostgreSQL + Prisma
- **AI service:** Python + FastAPI
- **Computer vision:** YOLO + OpenCV

Application features have not been implemented yet.

## Local development setup

Install dependencies from each application directory:

```bash
cd frontend && npm install
cd ../backend && npm install
```

Copy `.env.example` to `.env` at the repository root and `backend/.env.example` to `backend/.env`, then adjust the local values as needed. Keep real credentials in ignored `.env` files; the example files contain only safe placeholders.

The frontend development server uses **port 5173** and the backend API uses **port 5050** by default.
