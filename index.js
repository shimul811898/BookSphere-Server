import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { MongoClient, ObjectId, ServerApiVersion } from "mongodb";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const uri =
  process.env.MONGODB_URL ||
  "mongodb+srv://BookSphere:qJPUVteeFiuh7zsa@cluster0.iti6uao.mongodb.net/?retryWrites=true&w=majority";

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
});

let db;
let connectPromise = null;

async function connectDB() {
  if (db) return db;
  if (!connectPromise) {
    connectPromise = client
      .connect()
      .then(() => {
        db = client.db("booksphere");
        console.log("Connected to MongoDB successfully!");
        return db;
      })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  return connectPromise;
}

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    res.status(500).json({ message: "Database connection error", error: err.message });
  }
});

app.get("/", (req, res) => {
  res.send("BookSphere Server is running");
});

// Save footer contact / book request message
app.post("/contact", async (req, res) => {
  try {
    const { email, message } = req.body || {};
    if (!email || !message) {
      return res.status(400).json({ message: "Email and message are required" });
    }
    const database = client.db("booksphere");
    const doc = {
      email,
      message,
      createdAt: new Date().toISOString(),
    };
    await database.collection("messages").insertOne(doc);
    res.status(201).json({ success: true, message: "Message sent successfully!" });
  } catch (error) {
    res.status(500).json({ message: "Failed to send message", error: error.message });
  }
});

app.get("/books", async (req, res) => {
    const database = client.db("booksphere");
    const books = await database.collection("books").find().toArray();
    res.json(books);
  
});

// Get top 4 highest-rated books for homepage
app.get("/books/top-rated", async (req, res) => {
  try {
    const database = client.db("booksphere");
    const books = await database
      .collection("books")
      .find()
      .sort({ rating: -1, ratingCount: -1 })
      .limit(4)
      .toArray();
    res.json(books);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch top rated books", error: error.message });
  }
});

// Get latest added books
app.get("/books/latest", async (req, res) => {
  try {
    const database = client.db("booksphere");
    const books = await database
      .collection("books")
      .find()
      .sort({ createdAt: -1 })
      .limit(4)
      .toArray();
    res.json(books);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch latest books", error: error.message });
  }
});

// Get live library overview stats
app.get("/books/stats/overview", async (req, res) => {
  try {
    const database = client.db("booksphere");
    const authDb = client.db();

    const totalBooks = await database.collection("books").countDocuments();
    const categories = await database.collection("books").distinct("category");
    const addedMembers = await database.collection("members").countDocuments();
    const registeredUsers = await authDb.collection("user").countDocuments({ role: { $ne: "admin" } });
    const activeBorrows = await database.collection("borrows").countDocuments({ status: "Borrowed" });

    res.json({
      totalBooks,
      totalCategories: categories.length,
      totalMembers: addedMembers + registeredUsers,
      activeBorrows,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch overview stats", error: error.message });
  }
});

// Get most searched categories
app.get("/books/stats/categories", async (req, res) => {
  try {
    const database = client.db("booksphere");
    const stats = await database
      .collection("category_stats")
      .find({ searchCount: { $gt: 0 } })
      .sort({ searchCount: -1 })
      .limit(5)
      .toArray();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch category stats", error: error.message });
  }
});

// Track search queries to determine most searched categories
app.post("/books/track-search", async (req, res) => {
  try {
    const { categories } = req.body || {};
    if (!Array.isArray(categories) || categories.length === 0) {
      return res.status(400).json({ message: "Categories array is required" });
    }

    const database = client.db("booksphere");
    const col = database.collection("category_stats");
    const uniqueCats = Array.from(new Set(categories.filter(Boolean)));

    for (const category of uniqueCats) {
      await col.updateOne(
        { category },
        {
          $inc: { searchCount: 1 },
          $set: { updatedAt: new Date().toISOString() },
        },
        { upsert: true }
      );
    }

    const updatedStats = await col
      .find({ searchCount: { $gt: 0 } })
      .sort({ searchCount: -1 })
      .limit(5)
      .toArray();

    res.json({ success: true, data: updatedStats });
  } catch (error) {
    res.status(500).json({ message: "Failed to track search", error: error.message });
  }
});

app.get("/books/:id", async (req, res) => {
 
    const { id } = req.params;
    const database = client.db("booksphere");
    let query;
      query = { _id: new ObjectId(id) };
    const book = await database.collection("books").findOne(query);
    if (!book) {
      return res.status(404).json({ message: "Book not found" });
    }
    res.json(book);
});

app.get("/api/books", async (req, res) => {
    const database = client.db("booksphere");
    const books = await database.collection("books").find().toArray();
    res.json(books);
});

app.get("/api/books/:id", async (req, res) => {
    const { id } = req.params;
    const database = client.db("booksphere");
    let query;
      query = { _id: new ObjectId(id) };
   
    const book = await database.collection("books").findOne(query);
    if (!book) {
      return res.status(404).json({ message: "Book not found" });
    }
    res.json(book);
  
});

app.post("/borrows", async (req, res) => {
    const {
      bookId,
      bookTitle,
      bookImage,
      userName,
      userEmail,
      phone,
      memberId,
      borrowDate,
      returnDate,
      notes,
    } = req.body;

    if (!userName || !userEmail || !returnDate) {
      return res.status(400).json({ message: "Name, email, and return date are required" });
    }

    const database = client.db("booksphere");

    const existingActiveBorrow = await database.collection("borrows").findOne({
      userEmail,
      bookId: String(bookId),
      status: "Borrowed",
    });

    if (existingActiveBorrow) {
      return res.status(400).json({
        message: "You have already collected this book! You cannot collect the same book twice until you return it.",
      });
    }

    let bookQuery;
     bookQuery = { _id: new ObjectId(bookId) }; 
    const bookDoc = await database.collection("books").findOne(bookQuery);
    if (bookDoc && typeof bookDoc.stock === "number" && bookDoc.stock <= 0) {
      return res.status(400).json({ message: "Sorry, this book is currently out of stock in the library." });
    }

    const borrowRecord = {
      bookId: String(bookId),
      bookTitle,
      bookImage,
      userName,
      userEmail,
      phone: phone || "",
      memberId: memberId || "",
      borrowDate: borrowDate || new Date().toISOString().split("T")[0],
      returnDate,
      notes: notes || "",
      status: "Borrowed",
      createdAt: new Date(),
    };

    const result = await database.collection("borrows").insertOne(borrowRecord);

    if (bookDoc && typeof bookDoc.stock === "number") {
      await database.collection("books").updateOne(bookQuery, { $inc: { stock: -1 } });
    }

    res.status(201).json({
      success: true,
      message: "Book collected successfully! Please return it by the due date.",
      borrowId: result.insertedId,
      data: borrowRecord,
    });
 
});

const LATE_FEE_PER_DAY = 20;

const calculateLateFeeInfo = (returnDate, referenceDateStr) => {
  const refDate = referenceDateStr || new Date().toISOString().split("T")[0];
  if (!returnDate || typeof returnDate !== "string" || returnDate >= refDate) {
    return { overdueDays: 0, lateFee: 0, lateFeePerDay: LATE_FEE_PER_DAY };
  }
  const dueMs = new Date(returnDate).getTime();
  const refMs = new Date(refDate).getTime();
  if (Number.isNaN(dueMs) || Number.isNaN(refMs) || refMs <= dueMs) {
    return { overdueDays: 0, lateFee: 0, lateFeePerDay: LATE_FEE_PER_DAY };
  }
  const overdueDays = Math.max(1, Math.floor((refMs - dueMs) / (1000 * 60 * 60 * 24)));
  return {
    overdueDays,
    lateFee: overdueDays * LATE_FEE_PER_DAY,
    lateFeePerDay: LATE_FEE_PER_DAY,
  };
};

const enrichBorrowFee = (record) => {
  if (record.status === "Returned") {
    const computed =
      typeof record.lateFee === "number" && typeof record.overdueDays === "number"
        ? { overdueDays: record.overdueDays, lateFee: record.lateFee, lateFeePerDay: LATE_FEE_PER_DAY }
        : calculateLateFeeInfo(record.returnDate, record.returnedAt);
    return { ...record, ...computed };
  }
  return { ...record, ...calculateLateFeeInfo(record.returnDate) };
};

app.patch("/borrows/:id/return", async (req, res) => {
  try {
    const { id } = req.params;
    const { userEmail, userImage, rating, review } = req.body || {};
    const database = client.db("booksphere");

    let query;
    try {
      query = { _id: new ObjectId(id) };
    } catch {
      query = { _id: id };
    }

    if (userEmail) {
      query.userEmail = userEmail;
    }

    const borrowRecord = await database.collection("borrows").findOne(query);
    if (!borrowRecord) {
      return res.status(404).json({ message: "Borrow record not found" });
    }

    if (borrowRecord.status === "Returned") {
      return res.status(400).json({ message: "This book has already been returned" });
    }

    const parsedRating = Number(rating);
    const validRating =
      !isNaN(parsedRating) && parsedRating >= 1 && parsedRating <= 5
        ? parsedRating
        : null;

    const returnedAt = new Date().toISOString().split("T")[0];
    const { overdueDays, lateFee, lateFeePerDay } = calculateLateFeeInfo(
      borrowRecord.returnDate,
      returnedAt
    );

    const borrowUpdate = {
      status: "Returned",
      returnedAt,
      overdueDays,
      lateFee,
    };
    if (validRating !== null) {
      borrowUpdate.userRating = validRating;
    }
    if (review && typeof review === "string" && review.trim()) {
      borrowUpdate.userReview = review.trim();
    }

    await database.collection("borrows").updateOne(query, {
      $set: borrowUpdate,
    });

    // Save reader review into reviews collection if review text provided
    if (review && typeof review === "string" && review.trim()) {
      let resolvedName = borrowRecord.userName || "Library Member";
      let resolvedImage = userImage || "";
      if (borrowRecord.userEmail) {
        const userDoc = await client.db().collection("user").findOne({ email: borrowRecord.userEmail });
        if (userDoc?.name) resolvedName = userDoc.name;
        if (userDoc?.image !== undefined && userDoc?.image !== null) {
          resolvedImage = userDoc.image;
        }
      }

      await database.collection("reviews").insertOne({
        userName: resolvedName,
        userEmail: borrowRecord.userEmail || "",
        userImage: resolvedImage,
        bookTitle: borrowRecord.bookTitle || "",
        rating: validRating || 5,
        review: review.trim(),
        showOnHome: true,
        createdAt: new Date().toISOString(),
      });
    }

    let updatedBookRating = null;

    if (borrowRecord.bookId) {
      let bQuery;
      try {
        bQuery = { _id: new ObjectId(borrowRecord.bookId) };
      } catch {
        bQuery = { _id: borrowRecord.bookId };
      }

      const bookDoc = await database.collection("books").findOne(bQuery);
      const bookUpdateOp = { $inc: { stock: 1 } };

      if (bookDoc && validRating !== null) {
        const prevCount =
          typeof bookDoc.ratingCount === "number"
            ? bookDoc.ratingCount
            : bookDoc.rating
            ? 1
            : 0;
        const prevSum =
          typeof bookDoc.ratingSum === "number"
            ? bookDoc.ratingSum
            : bookDoc.rating || 0;
        const newCount = prevCount + 1;
        const newSum = prevSum + validRating;
        updatedBookRating = Number((newSum / newCount).toFixed(1));

        bookUpdateOp.$set = {
          rating: updatedBookRating,
          ratingCount: newCount,
          ratingSum: newSum,
        };
      }

      await database.collection("books").updateOne(bQuery, bookUpdateOp);
    }

    res.json({
      success: true,
      message:
        lateFee > 0
          ? `Book returned! Late fee: ৳${lateFee} (${overdueDays} day(s) overdue).`
          : "Book returned successfully to the library!",
      bookRating: updatedBookRating,
      overdueDays,
      lateFee,
      lateFeePerDay,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to return book", error: error.message });
  }
});

app.get("/borrows", async (req, res) => {
 
    const { email } = req.query;
    if (!email) {
      return res.status(400).json({ message: "Email query parameter is required" });
    }
    const database = client.db("booksphere");
    const records = await database
      .collection("borrows")
      .find({ userEmail: email })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(records.map(enrichBorrowFee));
 
});

app.get("/api/borrows", async (req, res) => {
    const { email } = req.query;
    if (!email) {
      return res.status(400).json({ message: "Email query parameter is required" });
    }
    const database = client.db("booksphere");
    const records = await database
      .collection("borrows")
      .find({ userEmail: email })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(records.map(enrichBorrowFee));
 
});

// ==================== ADMIN ROUTES ====================

app.post("/books", async (req, res) => {
  try {
    const { title, author, category, rating, image, description, stock } = req.body;
    if (!title || !author) {
      return res.status(400).json({ message: "Title and author are required" });
    }
    const newBook = {
      title,
      author,
      category: typeof category === "string" && category.trim() ? category.trim() : "General",
      rating: Number(rating) || 4.5,
      image: image || "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&q=80&w=600",
      description: description || "",
      stock: parseInt(stock) || 10,
      createdAt: new Date().toISOString(),
    };
    const database = client.db("booksphere");
    const result = await database.collection("books").insertOne(newBook);
    res.status(201).json({ success: true, message: "Book added successfully!", data: { _id: result.insertedId, ...newBook } });
  } catch (error) {
    res.status(500).json({ message: "Failed to add book", error: error.message });
  }
});

app.delete("/books/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const database = client.db("booksphere");
    let query;
    try { query = { _id: new ObjectId(id) }; } catch { query = { _id: id }; }
    const result = await database.collection("books").deleteOne(query);
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Book not found" });
    }
    res.json({ success: true, message: "Book deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete book", error: error.message });
  }
});

app.get("/admin/borrows", async (req, res) => {
  try {
    const database = client.db("booksphere");
    const records = await database.collection("borrows").find().sort({ createdAt: -1 }).toArray();
    res.json(records.map(enrichBorrowFee));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch borrow history", error: error.message });
  }
});

// Get members who collected books (grouped by collector)
app.get("/admin/collectors", async (req, res) => {
  try {
    const database = client.db("booksphere");
    const records = await database.collection("borrows").find().sort({ createdAt: -1 }).toArray();

    const grouped = {};
    records.forEach((r) => {
      const enriched = enrichBorrowFee(r);
      const key = r.userEmail || r.userName || String(r._id);
      if (!grouped[key]) {
        grouped[key] = {
          userName: r.userName || "Unknown",
          userEmail: r.userEmail || "",
          phone: r.phone || "-",
          memberId: r.memberId || "-",
          totalCollected: 0,
          activeCount: 0,
          totalLateFee: 0,
          books: [],
        };
      }
      grouped[key].totalCollected += 1;
      if (r.status !== "Returned") grouped[key].activeCount += 1;
      grouped[key].totalLateFee += enriched.lateFee;
      grouped[key].books.push({
        _id: r._id,
        bookTitle: r.bookTitle,
        borrowDate: r.borrowDate,
        returnDate: r.returnDate,
        returnedAt: r.returnedAt,
        status: r.status || "Borrowed",
        overdueDays: enriched.overdueDays,
        lateFee: enriched.lateFee,
      });
    });

    res.json(Object.values(grouped));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch book collectors", error: error.message });
  }
});

app.get("/admin/members", async (req, res) => {
  try {
    const booksphereDb = client.db("booksphere");
    const authDb = client.db();

    const addedMembers = await booksphereDb.collection("members").find().sort({ createdAt: -1 }).toArray();
    const registeredUsers = await authDb.collection("user").find().sort({ createdAt: -1 }).toArray();

    const combined = [
      ...addedMembers.map((m) => ({ ...m, source: "Library Member" })),
      ...registeredUsers
        .filter((u) => u.role !== "admin" && u.email !== "booksphere@gmail.com")
        .map((u) => ({
          _id: u._id,
          name: u.name,
          email: u.email,
          phone: u.phone || "-",
          memberId: u.memberId || `USR-${String(u._id).slice(-5).toUpperCase()}`,
          department: u.department || "Registered User",
          source: "Registered Account",
          createdAt: u.createdAt,
        })),
    ];

    res.json(combined);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch members", error: error.message });
  }
});

// Add a new library member
app.post("/admin/members", async (req, res) => {
  try {
    const { name, email, phone, memberId, department } = req.body;
    if (!name || !email) {
      return res.status(400).json({ message: "Member name and email are required" });
    }
    const database = client.db("booksphere");
    const existing = await database.collection("members").findOne({ email });
    if (existing) {
      return res.status(400).json({ message: "A member with this email already exists" });
    }
    const newMember = {
      name,
      email,
      phone: phone || "",
      memberId: memberId || `LIB-${Date.now().toString().slice(-4)}`,
      department: department || "General",
      createdAt: new Date().toISOString(),
    };
    const result = await database.collection("members").insertOne(newMember);
    res.status(201).json({ success: true, message: "Member added successfully!", data: { _id: result.insertedId, ...newMember } });
  } catch (error) {
    res.status(500).json({ message: "Failed to add member", error: error.message });
  }
});

async function attachLatestUserProfile(reviews) {
  const rawEmails = Array.from(new Set(reviews.map((r) => r.userEmail).filter(Boolean)));
  if (rawEmails.length === 0) return reviews;

  const queryEmails = Array.from(
    new Set([...rawEmails, ...rawEmails.map((e) => e.toLowerCase())])
  );
  const users = await client
    .db()
    .collection("user")
    .find({ email: { $in: queryEmails } })
    .toArray();

  const userMap = {};
  users.forEach((u) => {
    if (u.email) userMap[u.email.toLowerCase()] = u;
  });

  return reviews.map((r) => {
    const latestUser = r.userEmail ? userMap[r.userEmail.toLowerCase()] : null;
    if (!latestUser) return r;
    return {
      ...r,
      userName: latestUser.name || r.userName,
      userImage:
        latestUser.image !== undefined && latestUser.image !== null
          ? latestUser.image
          : r.userImage || "",
    };
  });
}

// Sync updated user profile (name/image) across reviews & borrows
app.patch("/users/sync-profile", async (req, res) => {
  try {
    const { email, name, image } = req.body || {};
    if (!email || typeof email !== "string") {
      return res.status(400).json({ message: "Email is required" });
    }

    const cleanEmail = email.trim();
    const emailCandidates = Array.from(new Set([cleanEmail, cleanEmail.toLowerCase()]));
    const database = client.db("booksphere");

    const reviewUpdate = {};
    const borrowUpdate = {};
    if (typeof name === "string" && name.trim()) {
      reviewUpdate.userName = name.trim();
      borrowUpdate.userName = name.trim();
    }
    if (typeof image === "string") {
      reviewUpdate.userImage = image;
    }

    if (Object.keys(reviewUpdate).length > 0) {
      await database.collection("reviews").updateMany(
        { userEmail: { $in: emailCandidates } },
        { $set: reviewUpdate }
      );
    }
    if (Object.keys(borrowUpdate).length > 0) {
      await database.collection("borrows").updateMany(
        { userEmail: { $in: emailCandidates } },
        { $set: borrowUpdate }
      );
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: "Failed to sync user profile", error: error.message });
  }
});

// Get approved client reviews for home page
app.get("/reviews", async (req, res) => {
  try {
    const database = client.db("booksphere");
    const reviews = await database
      .collection("reviews")
      .find({ showOnHome: { $ne: false } })
      .sort({ createdAt: -1 })
      .limit(4)
      .toArray();
    res.json(await attachLatestUserProfile(reviews));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch reviews", error: error.message });
  }
});

// Admin: get all reviews
app.get("/admin/reviews", async (req, res) => {
  try {
    const database = client.db("booksphere");
    const reviews = await database
      .collection("reviews")
      .find()
      .sort({ createdAt: -1 })
      .toArray();
    res.json(await attachLatestUserProfile(reviews));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch admin reviews", error: error.message });
  }
});

// Admin: toggle whether a review shows on the home page
app.patch("/admin/reviews/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { showOnHome } = req.body || {};
    const database = client.db("booksphere");
    let query;
    try {
      query = { _id: new ObjectId(id) };
    } catch {
      query = { _id: id };
    }

    const result = await database.collection("reviews").updateOne(query, {
      $set: { showOnHome: Boolean(showOnHome) },
    });
    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "Review not found" });
    }
    res.json({ success: true, showOnHome: Boolean(showOnHome) });
  } catch (error) {
    res.status(500).json({ message: "Failed to update review visibility", error: error.message });
  }
});

// Admin: delete a review
app.delete("/admin/reviews/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const database = client.db("booksphere");
    let query;
    try {
      query = { _id: new ObjectId(id) };
    } catch {
      query = { _id: id };
    }

    const result = await database.collection("reviews").deleteOne(query);
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Review not found" });
    }
    res.json({ success: true, message: "Review deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete review", error: error.message });
  }
});

if (!process.env.VERCEL) {
  const server = app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE" || err.code === "EACCES") {
      console.warn(`Port ${PORT} is occupied or reserved. Trying port 5001...`);
      app.listen(5001, () => {
        console.log(`Server is running on port 5001`);
      });
    } else {
      console.error("Server error:", err);
    }
  });
}

export default app;


