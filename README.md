# School Management System

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill in every value (MySQL login, `SESSION_SECRET`, `DEFAULT_PASSWORD`).
3. Create the MySQL database, then load `database/schema.mysql.sql`.
4. (Optional, once) copy old SQLite data: `node scripts/migrateSqliteToMysql.js`
5. Create an admin: `node scripts/createAdmin.js admin YourPassword123`
6. Start: `npm start`

## Student / teacher IDs - two different numbers
| Name | Where | Example | Used for |
|---|---|---|---|
| **Login ID** | `users.login_id` | `S001` | What people see, type to log in, and print on reports |
| **Internal id** | `users.id`, `students.user_id`, `marks.student_id`... | `37` | Linking tables only |

They never match, because `users` is shared by admin, teachers and students and has one
auto-number counter. To look at people without confusion use the views:

```sql
SELECT * FROM v_students;   -- internal_id, student_code (S001), full_name, class_name
SELECT * FROM v_teachers;
```

Login IDs are never reused: counters live in `id_counters`, so deleting S002 does not let a
new student become S002.

## Backups
Backups are SQL dumps in `database/backups/`. Restore with
`mysql -u USER -p DBNAME < database/backups/FILE.sql`.
Older `.db` files are the previous SQLite backups and are kept for reference.

## Student results
On `/pages/student/results.html` the student presses **View my results**, chooses an
academic year, and then sees the class and approved marks of **that** year (from the
`enrollments` table, not the current class). The **Print or save as PDF** button appears
once the year's results are shown.

## Security notes
- `SESSION_SECRET` must be your own long random text; the example value is refused.
- Login lock-out: 5 wrong passwords per ID+IP, 20 per IP, then 15 minutes. Admin can unlock on the
  Login security page. Wrong "current password" attempts on Change password are limited the same way.
- The server never trusts `X-Forwarded-For` / `CF-Connecting-IP` typed by a visitor (see `.env.example`).
- Changes sent from another website are refused (`Sec-Fetch-Site`), and accounts that still have the
  default password cannot use the API until they change it.
- Deactivating an admin signs them out immediately.
- Sessions are kept in memory: everyone is signed out when the server restarts.
