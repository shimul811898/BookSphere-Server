# BookSphere — Smart Library Management System (Server)

Backend REST API for **BookSphere**, built with **Express.js** and **MongoDB**. It powers book catalog management, search category analytics, book borrowing and stock tracking, automated **৳20/day** overdue late fee calculation, collector/member summaries, reader reviews, and contact messages.

- **Server Repository:** [BookSphere-Server](https://github.com/shimul811898/BookSphere-Server)
- **Client Repository:** [BookSphere-Client](https://github.com/shimul811898/BookSphere-Client)

---

## Features

- **Book Catalog & Discovery:** Fetch all books, top 4 highest-rated books, latest added books, single book details, live library overview stats, and search-tracked category statistics.
- **Borrow & Stock Management:** Prevents duplicate active borrows for the same user/book, validates stock before lending, decrements stock on borrow, and restores stock on return.
- **Automated Late Return Fee (`৳20/day`):**
  - Calculates live `overdueDays` and `lateFee` (`LATE_FEE_PER_DAY = 20`) on active overdue borrows across member and admin queries.
  - Persists `returnedAt`, `overdueDays`, and `lateFee` in MongoDB upon return (`PATCH /borrows/:id/return`).
- **Ratings & Reviews:** Saves optional 1–5 star ratings and text reviews on return, recalculates each book's average `rating` and `ratingCount`, and lets admins show/hide or delete reviews.
- **Gallery Image Payloads:** Configured with `express.json({ limit: "10mb" })` to support compressed base64 cover uploads alongside external URLs.
- **Admin Collector Analytics:** Groups borrows by collector (`GET /admin/collectors`) with total books collected, active borrows, per-book overdue status, and `totalLateFee`.
- **Deployment Ready:** Exports the Express `app` for serverless platforms like Vercel (`VERCEL` env) and automatically falls back from port `5000` to `5001` locally if port `5000` is occupied.

---

## Tech Stack

- **Runtime:** Node.js (ES Modules)
- **Framework:** Express `4.21.2`
- **Database:** MongoDB Node Driver `6.12.0`
- **Utilities:** `cors`, `dotenv`

---

## API Endpoints

### Health & Contact
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Health check message |
| `POST` | `/contact` | Store contact inquiry in `contacts` collection |

### Books & Analytics
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/books` / `/api/books` | Get all library books |
| `GET` | `/books/top-rated` | Top 4 books sorted by rating and rating count |
| `GET` | `/books/latest` | Latest 4 added books |
| `GET` | `/books/stats/overview` | Total books, categories, members, and active borrows |
| `GET` | `/books/stats/categories` | Top 5 most-searched categories |
| `POST` | `/books/track-search` | Increment search count for searched categories |
| `GET` | `/books/:id` / `/api/books/:id` | Get a single book by ID |
| `POST` | `/books` | Add a new book (trims custom categories, accepts image URL or base64) |
| `DELETE` | `/books/:id` | Delete a book by ID |

### Borrowing, Returns & Late Fees
| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/borrows` | Borrow a book (duplicate & stock check) |
| `PATCH` | `/borrows/:id/return` | Return book, restore stock, save rating/review, compute & persist `lateFee` |
| `GET` | `/borrows` / `/api/borrows` | Get member borrows by `?email=` enriched with `overdueDays` & `lateFee` |

### Admin & Reviews
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/admin/borrows` | All borrow records enriched with `overdueDays` & `lateFee` |
| `GET` | `/admin/collectors` | Borrow records grouped by collector with `totalLateFee` |
| `GET` | `/admin/members` | Registered users + manual library members |
| `POST` | `/admin/members` | Add a manual library member |
| `GET` | `/reviews` | Reviews flagged `showOnHome: true` |
| `GET` | `/admin/reviews` | All reader reviews |
| `PATCH` | `/admin/reviews/:id` | Toggle `showOnHome` visibility |
| `DELETE` | `/admin/reviews/:id` | Delete a review |

---

## Getting Started

### 1. Environment Variables
Create a `.env` file in `booksphare server/`:

```env
PORT=5000
MONGODB_URL=mongodb+srv://<username>:<password>@<cluster-url>/?retryWrites=true&w=majority
```

### 2. Install & Run Locally

```bash
npm install
npm run dev
# or
npm start
```

The server listens on `PORT` (default `5000`, falling back to `5001` if port `5000` is unavailable).
