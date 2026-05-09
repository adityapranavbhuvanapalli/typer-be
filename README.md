# 🏁 Typer Backend API

The high-performance REST API powering [Typer](https://github.com/adityapranavbhuvanapalli/typer), the ultimate competitive typing platform. This service handles authentication, challenge management, real-time stat processing, and global leaderboards.

## 🚀 Purpose & Features

This API is designed to provide a secure and scalable backend for competitive typing. Key features include:

- **JWT-Based Authentication**: Secure login and registration with 7-day token expiration.
- **OAuth Integration**: Seamless login via Google and GitHub.
- **Challenge Engine**: Management of difficulty-tiered challenges and daily rotations.
- **Stat Aggregation**: Automated calculation of WPM, accuracy, and streaks upon attempt submission.
- **Leaderboards**: Globally ranked user statistics with pagination support.
- **User Profiles**: Detailed profiles with performance history and editable social links.

## 🛠️ Tech Stack

- **Runtime**: [Node.js](https://nodejs.org/) with [TypeScript](https://www.typescriptlang.org/)
- **Framework**: [Express.js](https://expressjs.com/)
- **Database**: [PostgreSQL](https://www.postgresql.org/) (via [Supabase](https://supabase.com/))
- **ORM**: [Prisma](https://www.prisma.io/)
- **Authentication**: [Passport.js](https://www.passportjs.org/) (JWT, Google OAuth 2.0, GitHub OAuth 2.0)
- **Documentation**: [Swagger / OpenAPI 3.0](https://swagger.io/)

---

## 📖 API Documentation

The API is fully documented using Swagger. Once the server is running, you can access the interactive documentation at:

👉 `http://localhost:8000/api-docs`

### Primary Endpoints

| Category | Endpoint | Method | Description |
| :--- | :--- | :--- | :--- |
| **Auth** | `/api/v1/auth/register` | `POST` | Register a new user |
| | `/api/v1/auth/login` | `POST` | Login with credentials |
| | `/api/v1/auth/google` | `GET` | Google OAuth Login |
| | `/api/v1/auth/github` | `GET` | GitHub OAuth Login |
| | `/api/v1/auth/me` | `GET` | Get current user profile |
| **Challenges** | `/api/v1/challenges` | `GET` | List all challenges (paginated) |
| | `/api/v1/challenges/daily` | `GET` | Get today's daily challenge |
| | `/api/v1/challenges/:id` | `GET` | Get challenge by ID |
| **Attempts** | `/api/v1/attempts` | `POST` | Submit a typing attempt |
| **Leaderboards**| `/api/v1/leaderboards`| `GET` | Get global leaderboards |
| **Users** | `/api/v1/users/:username`| `GET` | Get public profile |
| | `/api/v1/users/:id` | `PUT` | Update user profile |

---

## 🏗️ Local Setup

### 1. Prerequisites
- **Node.js**: v18+
- **PostgreSQL**: A running instance (or a Supabase project)
- **npm**: v9+

### 2. Installation
```bash
git clone https://github.com/adityapranavbhuvanapalli/typer-be.git
cd typer-be
npm install
```

### 3. Environment Variables
Copy the example environment file and fill in your credentials:
```bash
cp .env.example .env
```
Key variables to configure:
- `DATABASE_URL`: Your PostgreSQL connection string.
- `JWT_SECRET`: A secure random string for signing tokens.
- `AUTH_GITHUB_ID` / `AUTH_GOOGLE_ID`: OAuth credentials from provider consoles.

### 4. Database Setup
Sync your database schema and generate the Prisma client:
```bash
npx prisma db push
npx prisma generate
```

### 5. Running the Server
**Development Mode (with auto-reload):**
```bash
npm run dev
```

**Production Build:**
```bash
npm run build
npm start
```

The API will be available at `http://localhost:8000`.

---

## 📄 License

This project is **Proprietary / Source-Available**. All rights are reserved by the copyright holder. 

The source code is provided for viewing and evaluation purposes only. No reuse, modification, or commercial use is permitted without express written consent from Aditya Pranav Bhuvanapalli.

See the [LICENSE](LICENSE) file for more details.
