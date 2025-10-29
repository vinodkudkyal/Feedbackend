//rnd_W5xJ6NmM9x3hojaUsnxSqYYtaVxZ
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import { fileURLToPath } from "url";
import path from "path";
import bodyParser from "body-parser";
import { createServer } from "http";
import multer from "multer";
import csv from "csv-parser";
import fs from "fs";
import nodemailer from "nodemailer";
import { PDFDocument } from "pdf-lib";
// import multer from "multer";
import { Resend } from "resend"; // ✅ New import

// Enable __dirname in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const storage = multer.memoryStorage(); // Store file in memory as buffer
// const upload = multer({ storage: storage });
// Multer setup for file uploads
const upload = multer(
  { dest: "uploads/" },
  {
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  }
);

const app = express();

// Middleware to parse JSON and form data
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true }));

// Multer setup for file uploads
// const storage = multer.memoryStorage(); // Store file in memory as buffer
// const upload = multer({ storage });

// // Email transporter
// const transporter = nodemailer.createTransport({
//   service: "gmail",
//   auth: {
//     user: "adtipati@gmail.com", // Replace with your email
//     pass: "tpyhpbwhxuwxsmae", // Replace with your email password or app-specific password
//   },
// });

// ✅ Initialize Resend client
const resend = new Resend("re_2kaPoXXv_ctEo4SuhvyJb1jhfsYXnjWR3");
// Add this near your other email transporter code
const otpStorage = new Map(); // Temporary storage for OTP

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.json());

// MongoDB Connection
const MONGO_URI =
  "mongodb+srv://shubhammusalecolab:IN7e72GxUn5gn40f@cluster0.pptpb.mongodb.net/FeedbackCWA?retryWrites=true&w=majority";

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("Connected to MongoDB"))
  .catch((err) => console.error("MongoDB connection error:", err));

// Schemas
const sessionSchema = new mongoose.Schema({
  title: String,
  status: {
    type: String,
    enum: ["scheduled", "active", "completed"],
    default: "scheduled",
  },
  date: String,
  startTime: String,
  duration: Number,
  description: String,
  formId: String,
  formTitle: String,
  remainingTime: Number,
  branch: String,
  year: String,
  terminationTime: Date,
  lastValidated: { type: Date, default: null },
  validationStatus: {
    type: String,
    enum: ["pending", "valid", "expired"],
    default: "pending",
  },
});

const studentSchema = new mongoose.Schema({
  username: { type: String, required: true },
  password: { type: String, required: true },
  attendance: { type: Number, required: true },
  Name: { type: String, required: true },
  rollNo: { type: Number, required: true },
  branch: { type: String, required: true },
  year: { type: String, required: true },
  submittedFeedbacks: { sessionTitle: String },
});

// Update subjectSchema
const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    department: { type: String, required: true },
    year: { type: String, required: true },
    assignedTeacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Faculty",
    },
  },
  { timestamps: true }
);

const facultySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      lowercase: true,
      validate: {
        validator: (v) => /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(v),
        message: (props) => `${props.value} is not a valid email!`,
      },
    },
    department: { type: String, required: true },
    year: { type: String },
    academicYear: { type: String, required: true }, // ✅ Add this
    semester: { type: String, required: true }, // ✅ Add this
    subjects: [
      {
        name: String,
        code: String,
      },
    ],
    feedback: [
      {
        date: String,
        academicLevels: [String],
        feedbackQuestions: [
          {
            Id: String,
            Question: String,
            responses: [
              { Option: String, Count: { type: Number, default: 0 } },
            ],
          },
        ],
        suggestions: String,
        complaints: String,
      },
    ],
    totalResponses: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const facultyDataSchema = new mongoose.Schema({
  faname: { type: String, required: true },
  faemail: { type: String, required: true, unique: true },
  fapassword: { type: String, required: true },
  department: { type: String, default: null }, // ✅ Only applicable for admin users
});


// Models
const Session = mongoose.model("Session", sessionSchema);
const Student = mongoose.model("Student", studentSchema);
const Subject = mongoose.model("Subject", subjectSchema);
const Faculty = mongoose.model("Faculty", facultySchema);
const FacultyData = mongoose.model("facultydatasaves", facultyDataSchema);

// Validation Middleware
const validateBranchYear = (req, res, next) => {
  const { branch, year } = req.body;
  if (!branch || !year)
    return res
      .status(400)
      .json({
        error: "Validation error",
        message: "Branch and year are required fields",
      });
  next();
};

// Routes
// 1. Authentication Routes

// app.post("/api/login", async (req, res) => {
//   const { username, password, role } = req.body;
//   try {
//     const user = await Student.findOne({ username, password });
//     if (user) {
//       const userData = {
//         name: user.Name,
//         email: user.username,
//         branch: user.branch,
//         year: user.year,
//         role,
//       };
//       res.status(200).json({ message: "Login successful", user: userData });
//     } else res.status(401).json({ message: "Invalid username or password" });
//   } catch (error) {
//     res.status(500).json({ message: "Server error", error: error.message });
//   }
// });

// Authentication Route for both Student and Faculty
// app.post("/api/login", async (req, res) => {
//   const { username, password } = req.body;

//   try {
//     // Check for admin first (username starts with 'admin' and has department)
//     const adminUser = await FacultyData.findOne({
//       faemail: username,
//       fapassword: password,
//       department: { $exists: true, $ne: null }
//     });

//     if (adminUser && username.toLowerCase().startsWith('admin')) {
//       return res.status(200).json({ 
//         message: "Admin login successful", 
//         user: {
//           name: adminUser.faname,
//           email: adminUser.faemail,
//           isAdmin: true,
//           department: adminUser.department
//         }
//       });
//     }
//     // Regular faculty login
//     const facultyUser = await FacultyData.findOne({
//       faemail: username,
//       fapassword: password,
//       department: { $exists: false } // or null
//     });

//     if (facultyUser) {
//       const userData = {
//         name: facultyUser.faname,
//         email: facultyUser.faemail,
//         isAdmin: false
//       };
//       return res.status(200).json({ 
//         message: "Faculty login successful", 
//         user: userData 
//       });
//     }

//     // Student login
//     const student = await Student.findOne({ username, password });
//     if (student) {
//       const userData = {
//         name: student.Name,
//         email: student.username,
//         branch: student.branch,
//         year: student.year,
//         isAdmin: false
//       };
//       return res.status(200).json({ 
//         message: "Student login successful", 
//         user: userData 
//       });
//     }

//     res.status(401).json({ message: "Invalid username or password" });
//   } catch (error) {
//     res.status(500).json({ message: "Server error", error: error.message });
//   }
// });




// app.post("/api/admin-login", async (req, res) => {
//   try {
//     const { username, password } = req.body;

//     // ✅ Fetch admin details from the facultyDataSchema
//     const admin = await FacultyData.findOne({
//       faemail: username,
//       fapassword: password,
//       department: { $ne: null }, // ✅ Ensures only admins are selected
//     });

//     if (!admin) {
//       return res.status(404).json({ message: "Invalid admin credentials" });
//     }

//     res.status(200).json({
//       message: "Admin login successful",
//       user: {
//         email: admin.faemail,
//         role: "admin",
//         department: admin.department, // ✅ Pass department info
//       },
//     });
//   } catch (error) {
//     console.error("❌ Error logging in admin:", error);
//     res.status(500).json({ message: "Server error", error: error.message });
//   }
// });
app.post("/api/login", async (req, res) => {
  const { username, password, role } = req.body;

  try {
    // Check for admin first (username starts with 'admin' and has department)
    const adminUser = await FacultyData.findOne({
      faemail: username,
      fapassword: password,
      department: { $exists: true, $ne: null }
    });

    if (adminUser && username.toLowerCase().startsWith('admin')) {
      return res.status(200).json({ 
        message: "Admin login successful", 
        user: {
          name: adminUser.faname,
          email: adminUser.faemail,
          role: "admin",
          department: adminUser.department
        }
      });
    }

    // Check for dean (username starts with 'dean' and has no department)
    const deanUser = await FacultyData.findOne({
      faemail: username,
      fapassword: password,
      department: { $exists: false } // or null
    });

    if (deanUser && username.toLowerCase().startsWith('dean')) {
      // Dean can only login in teacher role
      if (role !== "teacher") {
        return res.status(401).json({ 
          message: "Dean can only login as teacher" 
        });
      }
      return res.status(200).json({ 
        message: "Dean login successful", 
        user: {
          name: deanUser.faname,
          email: deanUser.faemail,
          role: "dean"
        }
      });
    }

    // Check if user is trying to login as faculty
    if (role === "teacher") {
      const facultyUser = await FacultyData.findOne({
        faemail: username,
        fapassword: password,
        department: { $exists: false } // or null
      });

      if (facultyUser) {
        // Regular faculty can't have username starting with 'admin' or 'dean'
        if (username.toLowerCase().startsWith('admin') || 
            username.toLowerCase().startsWith('dean')) {
          return res.status(401).json({ 
            message: "Invalid faculty credentials" 
          });
        }
        return res.status(200).json({ 
          message: "Faculty login successful", 
          user: {
            name: facultyUser.faname,
            email: facultyUser.faemail,
            role: "teacher"
          }
        });
      }
    }

    // Check if user is trying to login as student
    if (role === "student") {
      const student = await Student.findOne({ username, password });
      if (student) {
        // Students can't have username starting with 'admin' or 'dean'
        if (username.toLowerCase().startsWith('admin') || 
            username.toLowerCase().startsWith('dean')) {
          return res.status(401).json({ 
            message: "Invalid student credentials" 
          });
        }
        return res.status(200).json({ 
          message: "Student login successful", 
          user: {
            name: student.Name,
            email: student.username,
            branch: student.branch,
            year: student.year,
            role: "student"
          }
        });
      }
    }

    // If no match found
    res.status(401).json({ message: "Invalid credentials for selected role" });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// Student Routes
app.get("/api/students", async (req, res) => {
  try {
    const { branch, year } = req.query;
    const filter = {};
    if (branch) filter.branch = branch;
    if (year) filter.year = year;

    const students = await Student.find(filter);
    res.status(200).json(students);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post("/api/students", async (req, res) => {
  const { username, password, attendance, Name, rollNo, branch, year } =
    req.body;

  const student = new Student({
    username,
    password,
    attendance,
    Name,
    rollNo,
    branch,
    year,
  });

  try {
    const newStudent = await student.save();
    res.status(201).json(newStudent);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.delete("/api/students/:id", async (req, res) => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }
    res.status(200).json({ message: "Student deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post("/api/facultyFileUpload", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "No file uploaded" });

  const results = [];
  fs.createReadStream(req.file.path)
    .pipe(csv())
    .on("data", (data) => {
      const faname = data.name?.trim();
      const faemail = data.email?.trim();
      const fapassword = data.password?.trim();
      if (faname && faemail && fapassword)
        results.push({ faname, faemail, fapassword });
    })
    .on("error", (error) => {
      fs.unlinkSync(req.file.path);
      console.error("Error reading CSV:", error);
      return res
        .status(500)
        .json({ message: "Error reading CSV file", error: error.message });
    })
    .on("end", async () => {
      try {
        if (results.length === 0) {
          fs.unlinkSync(req.file.path);
          return res
            .status(400)
            .json({ message: "CSV file is empty or invalid" });
        }

        const validResults = [];
        for (const record of results) {
          const { faemail } = record;
          const existingFaculty = await FacultyData.findOne({ faemail });
          if (!existingFaculty) validResults.push(record);
        }

        if (validResults.length > 0) await FacultyData.insertMany(validResults);
        fs.unlinkSync(req.file.path);
        return res
          .status(200)
          .json({
            message: `${validResults.length} records successfully saved`,
            processedCount: validResults.length,
          });
      } catch (error) {
        console.error("MongoDB Error:", error);
        fs.unlinkSync(req.file.path);
        return res
          .status(500)
          .json({ message: "Error saving to MongoDB", error: error.message });
      }
    });
});

// Delete students (single or multiple)
app.delete("/api/students", async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids)) {
      return res.status(400).json({ message: "Invalid student IDs provided" });
    }

    const result = await Student.deleteMany({ _id: { $in: ids } });

    if (result.deletedCount > 0) {
      res
        .status(200)
        .json({
          message: `${result.deletedCount} students deleted successfully `,
        });
    } else {
      res
        .status(404)
        .json({ message: "No students found with the provided IDs" });
    }
  } catch (error) {
    console.error("Error deleting students:", error);
    res
      .status(500)
      .json({ message: "Error deleting students", error: error.message });
  }
});

app.get("/api/get-vijay-sangolgi", async (req, res) => {
  try {
    const facultyName = "Vijay Sangolgi";
    const faculties = await Faculty.find({ name: facultyName }).populate(
      "subjects"
    ); // Populate subjects
    if (!faculties || faculties.length === 0)
      return res.status(404).json({ message: "No faculty found" });

    const years = [...new Set(faculties.map((f) => f.year))];
    const subjects = [
      ...new Set(faculties.flatMap((f) => f.subjects.map((s) => s.name))),
    ];
    const branches = [...new Set(faculties.map((f) => f.department))];

    res
      .status(200)
      .json({
        message: "Faculty data retrieved successfully",
        faculties,
        years,
        subjects,
        branches,
      });
  } catch (error) {
    console.error("Error retrieving faculty data:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.get("/api/get-faculty-by-name", async (req, res) => {
  try {
    const facultyName = "Vijay Sangolgi";
    const faculty = await Faculty.findOne({ name: facultyName });
    if (!faculty) return res.status(404).json({ message: "Faculty not found" });

    res
      .status(200)
      .json({ message: "Faculty retrieved successfully", faculty });
  } catch (error) {
    console.error("Error retrieving faculty:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.get("/api/get-faculty/:id", async (req, res) => {
  try {
    const facultyId = req.params.id;
    const faculty = await Faculty.findById(facultyId);
    if (!faculty) return res.status(404).json({ message: "Faculty not found" });

    res
      .status(200)
      .json({ message: "Faculty retrieved successfully", faculty });
  } catch (error) {
    console.error("Error retrieving faculty:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.get("/api/get-total-responses", async (req, res) => {
  try {
    const { department, year, academicYear, semester } = req.query;

    if (!department || !year) {
      return res
        .status(400)
        .json({ message: "Department and year are required" });
    }

    // Build query dynamically
    let query = { department, year };
    if (academicYear) query.academicYear = academicYear;
    if (semester) query.semester = semester;

    const faculty = await Faculty.findOne(query);
    if (!faculty) {
      return res
        .status(404)
        .json({ message: "No faculty found for the selected filters" });
    }

    const totalResponses = faculty.totalResponses || 0;

    res.status(200).json({
      message: "Total responses retrieved successfully",
      facultyName: faculty.name,
      totalResponses,
    });
  } catch (error) {
    console.error("❌ Error retrieving total responses:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.get("/api/get-faculties", async (req, res) => {
  try {
    const { department, year, academicYear, semester } = req.query;

    // Build query dynamically
    let query = {};
    if (department) query.department = department;
    if (year) query.year = year;
    if (academicYear) query.academicYear = academicYear;
    if (semester) query.semester = semester;

    const faculties = await Faculty.find(query);

    res.status(200).json({
      message: "Total faculties retrieved successfully",
      faculties,
    });
  } catch (error) {
    console.error("❌ Error fetching total faculties:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.post("/api/faculty/add", async (req, res) => {
  try {
    const { name, email, department, years, academicYear, semester } = req.body;

    // Validate input (ensure academicYear and semester are provided)
    if (
      !name ||
      !email ||
      !department ||
      !years?.length ||
      !academicYear ||
      !semester
    ) {
      return res.status(400).json({
        error:
          "All fields (name, email, department, years, academicYear, semester) are required.",
      });
    }

    // ✅ Allow duplicate emails (No email check)
    const facultyInstances = years.map((year) => ({
      name,
      email,
      department,
      year,
      academicYear, // ✅ Ensure academic year is stored
      semester, // ✅ Ensure semester is stored
      subjects: [], // Initialize subjects as an empty array
    }));

    const savedFaculties = await Faculty.insertMany(facultyInstances);

    // Respond with formatted data
    res.status(201).json({
      message: "Faculty added successfully",
      faculties: savedFaculties.map((f) => ({
        _id: f._id,
        name: f.name,
        email: f.email,
        department: f.department,
        year: f.year,
        academicYear: f.academicYear, // ✅ Ensure academic year is returned
        semester: f.semester, // ✅ Ensure semester is returned
        subjects: f.subjects || [], // Ensure subjects exist
      })),
    });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({
      error: "Internal server error",
      details: error.message,
    });
  }
});

app.get("/api/faculty/facultydatasavefile", async (req, res) => {
  try {
    const faculties = await Faculty.find();
    res.json(faculties);
  } catch (error) {
    console.error("Error fetching faculty data:", error);
    res.status(500).json({ message: "Server error" });
  }
});
// In your backend (e.g., server.js or routes file)
app.post('/api/check-attendance', async (req, res) => {
  try {
    const { username } = req.body;
    console.log('Checking attendance for:', username);
    
    // Query student by username or email
    const student = await Student.findOne({ 
      $or: [
        { username: username },
        { email: username } // Also check by email if needed
      ]
    });
    
    if (!student) {
      console.log('Student not found');
      return res.status(404).json({ 
        message: "Student not found",
        attendancePercentage: 0,
        allowed: false
      });
    }

    // Get attendance percentage directly from the student record
    const attendancePercentage = student.attendance || 0;

    console.log(`Attendance for ${username}: ${attendancePercentage}%`);
    
    res.json({
      attendancePercentage,
      allowed: attendancePercentage >= 75,
      message: attendancePercentage >= 75 
        ? "Attendance requirement met" 
        : `Your attendance is ${attendancePercentage}%, which is below the required 75%`
    });
  } catch (error) {
    console.error("Attendance check error:", error);
    res.status(500).json({ 
      message: "Error checking attendance",
      error: error.message,
      attendancePercentage: 0,
      allowed: false
    });
  }
});


// // OTP generation and sending endpoint
// app.post("/api/send-otp", async (req, res) => {
//   const { email } = req.body;

//   if (!email) {
//     return res.status(400).json({ message: "Email is required" });
//   }

//   try {
//     // Generate a 6-digit OTP
//     const otp = Math.floor(100000 + Math.random() * 900000).toString();

//     // Store OTP temporarily (in production, use a proper cache like Redis)
//     otpStorage.set(email, otp);

//     // Set up email options
//     const mailOptions = {
//       from: "adtipati@gmail.com",
//       to: email,
//       subject: "Your Login OTP",
//       text: `Your OTP for login is: ${otp}\nThis OTP is valid for 10 minutes.`,
//       html: `
//         <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
//           <h2 style="color: #2563eb;">Your Login OTP</h2>
//           <p style="font-size: 16px;">Please use the following OTP to complete your login:</p>
//           <div style="background: #f3f4f6; padding: 20px; text-align: center; margin: 20px 0; border-radius: 5px;">
//             <span style="font-size: 24px; font-weight: bold; letter-spacing: 2px; color: #2563eb;">${otp}</span>
//           </div>
//           <p style="font-size: 14px; color: #6b7280;">This OTP is valid for 10 minutes. Please do not share it with anyone.</p>
//         </div>
//       `,
//     };

//     // Send email
//     await transporter.sendMail(mailOptions);

//     res.status(200).json({ 
//       message: "OTP sent successfully",
//       otp: otp // In development, we return the OTP for testing purposes
//     });
//   } catch (error) {
//     console.error("Error sending OTP:", error);
//     res.status(500).json({
//       message: "Failed to send OTP",
//       error: error.message,
//     });
//   }
// });

// // OTP verification endpoint (optional - you can verify on frontend if you prefer)
// app.post("/api/verify-otp", (req, res) => {
//   const { email, otp } = req.body;

//   if (!email || !otp) {
//     return res.status(400).json({ message: "Email and OTP are required" });
//   }

//   const storedOtp = otpStorage.get(email);

//   if (!storedOtp) {
//     return res.status(400).json({ message: "OTP expired or not found" });
//   }

//   if (storedOtp === otp) {
//     otpStorage.delete(email); // Remove used OTP
//     return res.status(200).json({ message: "OTP verified successfully" });
//   } else {
//     return res.status(400).json({ message: "Invalid OTP" });
//   }
// });


// ✅ Send OTP Endpoint
app.post("/api/send-otp", async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Email is required" });
  }

  try {
    // Generate a 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStorage.set(email, otp);

    // HTML Email Template
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb;">Your Login OTP</h2>
        <p style="font-size: 16px;">Please use the following OTP to complete your login:</p>
        <div style="background: #f3f4f6; padding: 20px; text-align: center; margin: 20px 0; border-radius: 5px;">
          <span style="font-size: 24px; font-weight: bold; letter-spacing: 2px; color: #2563eb;">${otp}</span>
        </div>
        <p style="font-size: 14px; color: #6b7280;">This OTP is valid for 10 minutes. Please do not share it with anyone.</p>
      </div>
    `;

    // ✅ Send email using Resend
    const { data, error } = await resend.emails.send({
      from: "Admin <adtipati@resend.dev>", // or a verified domain e.g., login@yourdomain.com
      to: email,
      subject: "Your Login OTP",
      html: htmlContent,
    });

    if (error) {
      console.error("Resend API Error:", error);
      return res.status(500).json({ message: "Failed to send OTP", error });
    }

    res.status(200).json({
      message: "OTP sent successfully",
      otp, // Return OTP for testing (remove in production)
      data,
    });
  } catch (error) {
    console.error("Error sending OTP:", error);
    res.status(500).json({
      message: "Failed to send OTP",
      error: error.message,
    });
  }
});

// ✅ Verify OTP Endpoint
app.post("/api/verify-otp", (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ message: "Email and OTP are required" });
  }

  const storedOtp = otpStorage.get(email);
  if (!storedOtp) {
    return res.status(400).json({ message: "OTP expired or not found" });
  }

  if (storedOtp === otp) {
    otpStorage.delete(email); // Remove used OTP
    return res.status(200).json({ message: "OTP verified successfully" });
  } else {
    return res.status(400).json({ message: "Invalid OTP" });
  }
});


// // Function to compress PDF
// const compressPDF = async (buffer) => {
//   try {
//     const pdfDoc = await PDFDocument.load(buffer);
//     const compressedBytes = await pdfDoc.save({ useObjectStreams: true });
//     return compressedBytes;
//   } catch (error) {
//     console.error("Error compressing PDF:", error);
//     throw error;
//   }
// };

// Simplified email sending endpoint
// app.post("/api/send-assurance-email", upload.single("pdf"), async (req, res) => {
//   console.log("Email endpoint called");

//   try {
//     const { facultyEmail } = req.body;
//     const pdfFile = req.file;

//     if (!facultyEmail) {
//       return res.status(400).json({ message: "Faculty email is required" });
//     }

//     if (!pdfFile) {
//       return res.status(400).json({ message: "PDF file is missing" });
//     }

//     console.log(`Preparing to send email to ${facultyEmail}, PDF size: ${pdfFile.size} bytes`);

//     // Nodemailer setup
//     const mailOptions = {
//       from: "adtipati@gmail.com",
//       to: facultyEmail,
//       subject: "Feedback Checked - Assurance",
//       text: "Dear Faculty, your feedback has been reviewed by the admin. Best regards, Admin",
//       attachments: [
//         {
//           filename: "faculty_feedback_report.pdf",
//           content: fs.createReadStream(pdfFile.path),
//           contentType: "application/pdf",
//         },
//       ],
//     };

//     console.log("Attempting to send email...");

//     await transporter.sendMail(mailOptions);
//     console.log("Email sent successfully!");

//     res.status(200).json({ message: "Assurance email sent successfully" });
//   } catch (error) {
//     console.error("Email sending error:", error);
//     res.status(500).json({
//       message: "Failed to send email",
//       error: error.message,
//     });
//   }
// });
app.post(
  "/api/send-assurance-email",
  upload.single("pdf"),
  async (req, res) => {
    console.log("Email endpoint called");

    try {
      const { facultyEmail } = req.body;
      const pdfFile = req.file;

      if (!facultyEmail) {
        return res.status(400).json({ message: "Faculty email is required" });
      }

      if (!pdfFile) {
        return res.status(400).json({ message: "PDF file is missing" });
      }

      console.log(
        `Preparing to send email to ${facultyEmail}, PDF size: ${pdfFile.size} bytes`
      );

      // Nodemailer setup
      const mailOptions = {
        from: "adtipati@gmail.com",
        to: facultyEmail,
        subject: "Feedback Checked - Assurance",
        text: "Dear Faculty, your feedback has been reviewed by the admin. Best regards, Admin",
        attachments: [
          {
            filename: "faculty_feedback_report.pdf",
            content: fs.createReadStream(pdfFile.path),
            contentType: "application/pdf",
          },
        ],
      };

      console.log("Attempting to send email...");

      await transporter.sendMail(mailOptions);
      console.log("Email sent successfully!");

      res.status(200).json({ message: "Assurance email sent successfully" });
    } catch (error) {
      console.error("Email sending error:", error);
      res.status(500).json({
        message: "Failed to send email",
        error: error.message,
      });
    }
  }
);

app.get("/api/unassigned-teachers", async (req, res) => {
  try {
    const { department, year, academicYear, semester } = req.query;

    if (!department || !year) {
      return res
        .status(400)
        .json({ message: "Department and year are required" });
    }

    // Build query dynamically
    let query = { department, year };
    if (academicYear) query.academicYear = academicYear;
    if (semester) query.semester = semester;

    // Find teachers in the requested department-year
    const teachers = await Faculty.find(query).populate({
      path: "subjects",
      match: {
        department: department, // Check SUBJECT'S department
        year: year, // Check SUBJECT'S year
        ...(academicYear && { academicYear }),
        ...(semester && { semester }),
      },
    });

    // Filter teachers with NO subjects in THEIR OWN department-year
    const unassignedTeachers = teachers.filter(
      (teacher) => teacher.subjects.length === 0
    );

    res.status(200).json(unassignedTeachers);
  } catch (error) {
    console.error("❌ Error fetching unassigned teachers:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.post("/api/subjects/assign", async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { name, code, department, year, teacherId } = req.body;

    // Validation with trimmed input, but preserving original case
    if (!name || name.trim() === "") {
      throw new Error("Subject name is required");
    }

    if (!code || code.trim() === "") {
      throw new Error("Subject code is required");
    }

    // Create subject with original name and uppercase code
    const newSubject = new Subject({
      name: name, // Keep the original name as entered
      code: code.toUpperCase(), // Convert code to uppercase for consistency
      department,
      year,
      assignedTeacher: teacherId,
    });

    // Save subject with session
    const savedSubject = await newSubject.save({ session });

    // Update teacher - add subject to their list
    await Faculty.findByIdAndUpdate(
      teacherId,
      {
        $push: {
          subjects: {
            _id: savedSubject._id,
            name: savedSubject.name,
            code: savedSubject.code,
          },
        },
      },
      { new: true, session }
    );

    await session.commitTransaction();
    session.endSession();

    res.status(201).json(savedSubject);
  } catch (error) {
    await session.abortTransaction();
    session.endSession();

    console.error("Subject Save Error:", {
      message: error.message,
      stack: error.stack,
      requestBody: req.body,
    });

    res.status(400).json({
      message: "Failed to save subject",
      error: error.message,
    });
  }
});
// Unassign Subject from Teacher
app.post("/api/subjects/unassign", async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { subjectId, teacherId } = req.body;

    // Remove subject from teacher's subjects array by matching the _id field
    await Faculty.findByIdAndUpdate(
      teacherId,
      { $pull: { subjects: { _id: subjectId } } },
      { session }
    );

    // Remove teacher assignment from the subject
    await Subject.findByIdAndUpdate(
      subjectId,
      { $unset: { assignedTeacher: "" } },
      { session }
    );

    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ message: "Unassigned successfully" });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res
      .status(500)
      .json({ message: "Unassignment failed", error: error.message });
  }
});
// Bulk Unassign Subjects
app.post("/api/subjects/bulk-unassign", async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { department, year } = req.body;
    if (!department || !year) {
      return res
        .status(400)
        .json({ message: "Department and year are required" });
    }

    // Find all subjects in the specified department and year
    const subjects = await Subject.find({ department, year })
      .session(session)
      .select("_id assignedTeacher");

    // Collect unique teacher IDs from all assigned subjects
    const teacherIds = [
      ...new Set(
        subjects
          .filter((subject) => subject.assignedTeacher)
          .map((subject) => subject.assignedTeacher.toString())
      ),
    ];

    // Remove assigned teachers from all subjects
    await Subject.updateMany(
      { department, year },
      { $unset: { assignedTeacher: "" } },
      { session }
    );

    // Remove subjects from all affected teachers
    await Faculty.updateMany(
      { _id: { $in: teacherIds } },
      { $pull: { subjects: { _id: { $in: subjects.map((s) => s._id) } } } },
      { session }
    );

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({ message: "All subjects unassigned successfully" });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(500).json({
      message: "Failed to unassign all subjects",
      error: error.message,
    });
  }
});

// Update the subjects endpoint to only return assigned subjects
app.get("/api/subjects", async (req, res) => {
  try {
    const { department, year, academicYear, semester } = req.query;

    if (!department || !year) {
      return res
        .status(400)
        .json({ message: "Department and year are required" });
    }

    // Build query dynamically
    let query = {
      department,
      year,
      assignedTeacher: { $exists: true, $ne: null },
    };

    // Handle academicYear filter - include both documents with matching academicYear 
    // AND documents where academicYear is missing (for backward compatibility)
    if (academicYear) {
      query.$or = [
        { academicYear: academicYear },
        { academicYear: { $exists: false } }
      ];
    }

    // Handle semester filter similarly
    if (semester) {
      query.$or = [
        ...(query.$or || []), // Preserve existing $or conditions
        { semester: semester },
        { semester: { $exists: false } }
      ];
    }

    // Simplify if both filters are empty
    if (!academicYear && !semester) {
      delete query.$or;
    }

    // Fetch subjects with assigned teachers
    const subjects = await Subject.find(query)
      .populate({
        path: "assignedTeacher",
        select: "name email department year",
      })
      .lean();

    // ✅ Log retrieved subjects for debugging
    console.log("📌 Subjects Retrieved:", JSON.stringify(subjects, null, 2));

    // Add default values for missing fields in the response
    const processedSubjects = subjects.map(subject => ({
      ...subject,
      academicYear: subject.academicYear || academicYear || '2023-24', // Fallback to filter value or default
      semester: subject.semester || semester || 'Semester 1'           // Fallback to filter value or default
    }));

    // ✅ Check if assigned teachers are actually populated
    processedSubjects.forEach((subject) => {
      if (!subject.assignedTeacher || !subject.assignedTeacher.name) {
        console.warn(
          `⚠️ Subject "${subject.name}" (ID: ${subject._id}) has no assigned teacher!`
        );
      }
    });

    res.status(200).json(processedSubjects);
  } catch (error) {
    console.error("❌ Error fetching subjects:", error);
    res
      .status(500)
      .json({ message: "Error fetching subjects", error: error.message });
  }
});

app.post("/api/upload", upload.single("file"), (req, res) => {
  const results = [];
  fs.createReadStream(req.file.path)
    .pipe(csv())
    .on("data", (data) =>
      results.push({
        name: data.name?.trim() || "",
        email: data.email?.trim() || "",
        department: data.department?.trim() || "",
        year: data.year?.trim() || "",
      })
    )
    .on("end", async () => {
      try {
        const validResults = [];
        for (const record of results) {
          const { email, year } = record;
          const existingFaculty = await Faculty.findOne({ email, year });
          if (!existingFaculty) validResults.push(record);
        }

        if (validResults.length > 0) await Faculty.insertMany(validResults);
        fs.unlinkSync(req.file.path);
        res
          .status(200)
          .json({
            message: "File uploaded and data saved to MongoDB",
            processedCount: validResults.length,
          });
      } catch (error) {
        res
          .status(500)
          .json({ message: "Error saving to MongoDB", error: error.message });
      }
    });
});




app.delete("/api/sessions/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await Session.findByIdAndDelete(id);
    res.json({ message: "Session deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: "Error deleting session" });
  }
});

app.get("/api/sessions", async (req, res) => {
  try {
    const sessions = await Session.find();
    res.json(sessions);
  } catch (error) {
    res.status(500).json({ error: "Error fetching sessions" });
  }
});

app.get("/api/sessions/active", async (req, res) => {
  try {
    const activeSession = await Session.findOne({ status: "active" });
    if (!activeSession)
      return res.status(404).json({ message: "No active session found" });
    res.json([activeSession]);
  } catch (error) {
    res.status(500).json({ error: "Error fetching active session" });
  }
});

app.post("/api/sessions", async (req, res) => {
  try {
    const newSession = new Session(req.body);
    await newSession.save();
    res.status(201).json(newSession);
  } catch (error) {
    res.status(500).json({ error: "Error creating session" });
  }
});

// Update the session status endpoint to return proper terminationTime
// Update the session status endpoint
// Update the session status endpoint to return proper terminationTime
app.patch("/api/sessions/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status, startTime, remainingTime } = req.body;

    if (status === "active") {
      const currentTime = new Date();
      const session = await Session.findById(id);

      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }

      // Calculate termination time
      const terminationTime = new Date(
        currentTime.getTime() + session.duration * 60000
      );

      // Deactivate any other active sessions
      await Session.updateMany(
        { status: "active", _id: { $ne: id } },
        { status: "completed", remainingTime: null }
      );

      // Update session status
      session.status = status;
      session.startTime = startTime || currentTime.toISOString();
      session.remainingTime = remainingTime || session.duration * 60;
      session.terminationTime = terminationTime; // Set termination time
      await session.save();

      return res.json(session);
    }

    const updatedSession = await Session.findByIdAndUpdate(
      id,
      { status, startTime, remainingTime },
      { new: true }
    );

    if (!updatedSession) {
      return res.status(404).json({ error: "Session not found" });
    }

    res.json(updatedSession);
  } catch (error) {
    res.status(500).json({ error: "Error updating session status" });
  }
});

app.patch("/api/sessions/:id/time", async (req, res) => {
  try {
    const { id } = req.params;
    const { remainingTime } = req.body;

    const updatedSession = await Session.findByIdAndUpdate(
      id,
      { remainingTime },
      { new: true }
    );
    if (remainingTime <= 0) {
      updatedSession.status = "completed";
      await updatedSession.save();
    }

    res.json(updatedSession);
  } catch (error) {
    res.status(500).json({ error: "Error updating remaining time" });
  }
});

app.post("/api/validate-session", async (req, res) => {
  try {
    const { branch, year, role } = req.body;

    // ✅ Allow admins to bypass session validation
    if (role === "admin") {
      return res.status(200).json({ 
        status: "valid", 
        message: "Admin has direct access.",
        activeSession: false,
        shouldRedirect: false
      });
    }

    // ✅ Ensure branch and year are required for other users
    if (!branch || !year) {
      return res.status(400).json({
        status: "error",
        message: "Branch and year are required",
      });
    }

    const session = await Session.findOne({
      branch,
      year,
      status: { $in: ["active", "scheduled"] },
    });

    if (!session) {
      return res.json({
        status: "inactive",
        activeSession: false,
        shouldRedirect: false,
      });
    }

    const now = new Date();
    const sessionStart = new Date(session.date + " " + session.startTime);
    const sessionEnd = new Date(
      sessionStart.getTime() + session.duration * 60000
    );

    let validationResult = {
      status: "expired",
      message: "Session has expired",
      activeSession: false,
      session: null,
      shouldRedirect: false,
    };

    // Check for termination time first
    if (session.terminationTime && now > session.terminationTime) {
      session.status = "completed";
      session.validationStatus = "expired";
      await session.save();
      return res.json(validationResult);
    }

    if (now < sessionStart) {
      validationResult = {
        status: "pending",
        message: "Session has not started yet",
        activeSession: false,
        session: null,
        shouldRedirect: false,
      };
    } else if (now >= sessionStart && now <= sessionEnd) {
      validationResult = {
        status: "active",
        message: "Session is active",
        activeSession: true,
        shouldRedirect: true,
        session: {
          ...session.toObject(),
          remainingTime: Math.floor((sessionEnd - now) / 1000),
        },
      };
    } else if (now > sessionEnd) {
      if (session.status !== "completed") {
        session.status = "completed";
        session.validationStatus = "expired";
        await session.save();
      }
    }

    if (now > sessionStart) {
      session.lastValidated = now;
      await session.save();
    }

    res.json(validationResult);
  } catch (error) {
    res.status(500).json({
      status: "error",
      message: "Error validating session",
      error: error.message,
    });
  }
});


app.post("/api/update-session", async (req, res) => {
  try {
    const { branch, year, status } = req.body;
    if (!branch || !year)
      return res.status(400).json({ message: "Branch and year are required" });

    const session = await Session.findOne({
      branch,
      year,
      status: { $ne: "completed" },
    });
    if (!session)
      return res
        .status(404)
        .json({ message: "Session not found or already completed" });

    const currentTime = new Date();
    const sessionStart = new Date(`${session.date}T${session.startTime}`);
    const sessionEnd = new Date(
      sessionStart.getTime() + session.duration * 60000
    );

    if (currentTime > sessionEnd) {
      session.status = "completed";
      await session.save();
      return res.json({ message: "Session updated as completed", session });
    } else
      return res.json({
        message: "Session is still active or pending",
        session,
      });
  } catch (error) {
    console.error("Error updating session:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

app.get("/api/faculty-feedback/by-email/:email", async (req, res) => {
  try {
    const { email } = req.params;

    if (!email) {
      return res.status(400).json({ message: "Email parameter is required" });
    }

    // Fetch all faculty instances matching the email
    const faculties = await Faculty.find({ email: email.toLowerCase() });

    if (!faculties || faculties.length === 0) {
      return res.status(404).json({ message: "Faculty not found" });
    }

    // Extract unique years and subjects across all instances
    const years = [...new Set(faculties.map((f) => f.year))];
    const subjects = [
      ...new Set(faculties.flatMap((f) => f.subjects.map((s) => s.name))),
    ];

    res.status(200).json({
      faculties, // Return all faculty instances
      years,
      subjects,
    });
  } catch (error) {
    console.error("Error retrieving faculty feedback:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.get("/api/faculty/filterser", async (req, res) => {
  try {
    const { department, year } = req.query;

    // Build query based on provided filters
    const query = {};
    if (department) query.department = department;
    if (year) query.year = year;

    // Find faculties matching the query
    const faculties = await Faculty.find(query)
      .select("name email department year")
      .lean();

    res.status(200).json({
      message: "Faculties retrieved successfully",
      faculties,
    });
  } catch (error) {
    console.error("Error fetching faculties:", error);
    res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
});

app.get("/api/faculty-feedback/:id", async (req, res) => {
  try {
    const faculty = await Faculty.findById(req.params.id);
    if (!faculty) {
      return res.status(404).json({ message: "Faculty not found" });
    }
    res.status(200).json({ feedback: faculty.feedback });
  } catch (error) {
    console.error("Error retrieving faculty feedback:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.post("/api/sessions/branch-year", validateBranchYear, async (req, res) => {
  try {
    const { branch, year } = req.body;
    const activeSession = await Session.findOne({
      status: "active",
      branch,
      year,
    }).select("-__v");

    res.json({
      activeSession: !!activeSession,
      session: activeSession,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res
      .status(500)
      .json({
        error: "Server error",
        message: "Error checking session status",
      });
  }
});

app.get("/api/faculty", async (req, res) => {
  const { year, branch } = req.query;
  try {
    if (!year || !branch)
      return res
        .status(400)
        .json({ message: "Year and branch are required", faculty: [] });

    const facultyList = await Faculty.find({
      year,
      department: branch,
      subjects: { $exists: true, $not: { $size: 0 } },
    });
    const formattedFaculty = facultyList.map((faculty) => ({
      id: faculty._id,
      name: faculty.name,
      subjects: faculty.subjects || [],
      deadline: "October 31, 2024",
    }));

    res
      .status(200)
      .json({
        message: "Faculty retrieved successfully",
        faculty: formattedFaculty,
      });
  } catch (error) {
    console.error("Error fetching faculty:", error);
    res
      .status(500)
      .json({ message: "Server error", faculty: [], error: error.message });
  }
});

app.post("/api/add-faculty", async (req, res) => {
  try {
    const { name, year, department, subjects, email } = req.body;
    const faculty = new Faculty({
      name,
      year,
      department,
      subjects: Array.isArray(subjects) ? subjects : [subjects],
      email,
    });
    await faculty.save();

    res.status(201).json({ message: "Faculty added successfully" });
  } catch (error) {
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/faculty-feedback/:id", async (req, res) => {
  try {
    const faculty = await Faculty.findById(req.params.id);
    if (!faculty) return res.status(404).json({ message: "Faculty not found" });

    res
      .status(200)
      .json({
        message: "Faculty feedback retrieved successfully",
        feedback: faculty.feedback,
      });
  } catch (error) {
    console.error("Error retrieving faculty feedback:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// app.post("/api/submit-feedback", async (req, res) => {
//   try {
//     const { FacultyName, Department, Date: submissionDate, AcademicLevels, Subject, FeedbackQuestions, Suggestions, studentUsername, Complaints } = req.body;

//     const faculty = await Faculty.findOne({ name: FacultyName, department: Department, "subjects.name": Subject });
//     if (!faculty) return res.status(404).json({ message: "Faculty not found" });

//     faculty.totalResponses = (faculty.totalResponses || 0) + 1;
//     const currentYear = new Date().getFullYear().toString();

//     const existingFeedbackIndex = faculty.feedback.findIndex((f) => f.academicYear === currentYear && f.academicLevels.includes(AcademicLevels));
//     if (existingFeedbackIndex !== -1) {
//       const existingFeedback = faculty.feedback[existingFeedbackIndex];
//       FeedbackQuestions.forEach((newQuestion) => {
//         const existingQuestionIndex = existingFeedback.feedbackQuestions.findIndex((q) => q.Id === newQuestion.Id);
//         if (existingQuestionIndex !== -1) {
//           newQuestion.Responses.forEach((newResponse) => {
//             if (newResponse.Count > 0) {
//               const existingResponseIndex = existingFeedback.feedbackQuestions[existingQuestionIndex].responses.findIndex((r) => r.Option === newResponse.Option);
//               if (existingResponseIndex !== -1) existingFeedback.feedbackQuestions[existingQuestionIndex].responses[existingResponseIndex].Count += 1;
//               else existingFeedback.feedbackQuestions[existingQuestionIndex].responses.push({ Option: newResponse.Option, Count: 1 });
//             }
//           });
//         } else existingFeedback.feedbackQuestions.push({ Id: newQuestion.Id, Question: newQuestion.Question, responses: newQuestion.Responses.filter((r) => r.Count > 0).map((r) => ({ Option: r.Option, Count: 1 })) });
//       });

//       if (Suggestions) existingFeedback.suggestions = existingFeedback.suggestions ? `${existingFeedback.suggestions}\n${Suggestions}` : Suggestions;
//       if (Complaints) existingFeedback.complaints = existingFeedback.complaints ? `${existingFeedback.complaints}\n${Complaints}` : Complaints;
//       faculty.feedback[existingFeedbackIndex] = existingFeedback;
//     } else {
//       const newFeedback = {
//         academicYear: currentYear,
//         date: submissionDate || new Date().toISOString().split("T")[0],
//         academicLevels: Array.isArray(AcademicLevels) ? AcademicLevels : [AcademicLevels],
//         feedbackQuestions: FeedbackQuestions.map((question) => ({
//           Id: question.Id,
//           Question: question.Question,
//           responses: question.Responses.filter((r) => r.Count > 0).map((response) => ({ Option: response.Option, Count: 1 })),
//         })),
//         suggestions: Suggestions || "",
//         complaints: Complaints || "",
//       };
//       faculty.feedback.push(newFeedback);
//     }

//     await faculty.save();

//     const student = await Student.findOne({ Name: studentUsername });
//     if (student) {
//       const activeSession = await Session.findOne({ status: "active" });
//       if (activeSession) {
//         const sessionTitle = activeSession.title;
//         if (student.submittedFeedbacks?.sessionTitle !== sessionTitle) {
//           student.submittedFeedbacks = { sessionTitle };
//           await student.save();
//         }
//       }
//     }

//     res.status(200).json({ message: "Feedback saved successfully", faculty: { name: faculty.name, department: faculty.department, year: faculty.year, feedbackCount: faculty.feedback.length, totalResponses: faculty.totalResponses }, sessionRecorded: !!student });
//   } catch (error) {
//     console.error("Error in submit-feedback endpoint:", error.message);
//     res.status(500).json({ error: "Internal server error", details: error.message });
//   }
// });

app.get("/api/faculty/filter", async (req, res) => {
  try {
    const { department, year } = req.query;
    if (!department || !year)
      return res
        .status(400)
        .json({ message: "Department and year are required" });

    const faculties = await Faculty.find({ department, year }).select(
      "name email department year"
    );
    res
      .status(200)
      .json({ message: "Faculties retrieved successfully", faculties });
  } catch (error) {
    console.error("Error fetching faculties:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.use((req, res) => res.status(404).json({ message: "Endpoint not found" }));

// Create HTTP server with error handling
const server = createServer(app);
const PORT = process.env.PORT || 5000;

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.log(
      `Port ${PORT} is already in use. Trying an alternative port...`
    );
    setTimeout(() => {
      server.close();
      server.listen(PORT + 1);
    }, 1000);
  } else console.error("Server error:", error);
});

// Start server
server.listen(PORT, () =>
  console.log(`Unified server running on http://localhost:${PORT}`)
);

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("Shutting down gracefully...");
  server.close(() => {
    mongoose.connection.close(false, () => {
      console.log("MongoDB connection closed.");
      process.exit(0);
    });
  });
});

app.post("/api/submit-feedback", async (req, res) => {
  try {
    const {
      FacultyName,
      Department,
      Date: submissionDate,
      AcademicLevels,
      Subject,
      FeedbackQuestions,
      studentUsername,
      Suggestions,
      Complaints,
    } = req.body;

    // Validate required fields
    if (
      !FacultyName ||
      !Department ||
      !AcademicLevels ||
      !FeedbackQuestions ||
      !studentUsername
    ) {
      return res
        .status(400)
        .json({ message: "Missing required fields in the request body." });
    }

    // Check if the session is active
    const activeSession = await Session.findOne({ status: "active" });
    if (!activeSession) {
      return res
        .status(400)
        .json({
          message:
            "No active session found. Feedback submission is not allowed.",
        });
    }

    // Check if the session has expired
    const now = new Date();
    const sessionStart = new Date(
      `${activeSession.date} ${activeSession.startTime}`
    );
    const sessionEnd = new Date(
      sessionStart.getTime() + activeSession.duration * 60000
    );

    if (now > sessionEnd) {
      return res
        .status(400)
        .json({
          message: "Session has expired. Feedback submission is not allowed.",
        });
    }

    // Find the faculty
    const faculty = await Faculty.findOne({
      name: FacultyName,
      department: Department,
      "subjects.name": Subject,
    });
    if (!faculty) {
      return res.status(404).json({ message: "Faculty not found." });
    }

    // Increment total responses
    faculty.totalResponses = (faculty.totalResponses || 0) + 1;
    const currentYear = new Date().getFullYear().toString();

    // Check for existing feedback for the current academic year and level
    // const existingFeedbackIndex = faculty.feedback.findIndex(
    //   (f) => f.academicYear === currentYear && f.academicLevels.includes(AcademicLevels)
    // );

    const existingFeedbackIndex = faculty.feedback.findIndex(
      f.academicLevels.includes(AcademicLevels)
    );

    if (existingFeedbackIndex !== -1) {
      // Update existing feedback
      const existingFeedback = faculty.feedback[existingFeedbackIndex];
      FeedbackQuestions.forEach((newQuestion) => {
        const existingQuestionIndex =
          existingFeedback.feedbackQuestions.findIndex(
            (q) => q.Id === newQuestion.Id
          );
        if (existingQuestionIndex !== -1) {
          // Update existing responses
          newQuestion.Responses.forEach((newResponse) => {
            if (newResponse.Count > 0) {
              const existingResponseIndex = existingFeedback.feedbackQuestions[
                existingQuestionIndex
              ].responses.findIndex((r) => r.Option === newResponse.Option);
              if (existingResponseIndex !== -1) {
                existingFeedback.feedbackQuestions[
                  existingQuestionIndex
                ].responses[existingResponseIndex].Count += 1;
              } else {
                existingFeedback.feedbackQuestions[
                  existingQuestionIndex
                ].responses.push({
                  Option: newResponse.Option,
                  Count: 1,
                });
              }
            }
          });
        } else {
          // Add new question
          existingFeedback.feedbackQuestions.push({
            Id: newQuestion.Id,
            Question: newQuestion.Question,
            responses: newQuestion.Responses.filter((r) => r.Count > 0).map(
              (r) => ({
                Option: r.Option,
                Count: 1,
              })
            ),
          });
        }
      });

      // Append suggestions and complaints
      if (Suggestions) {
        existingFeedback.suggestions = existingFeedback.suggestions
          ? `${existingFeedback.suggestions}\n${Suggestions}`
          : Suggestions;
      }
      if (Complaints) {
        existingFeedback.complaints = existingFeedback.complaints
          ? `${existingFeedback.complaints}\n${Complaints}`
          : Complaints;
      }

      faculty.feedback[existingFeedbackIndex] = existingFeedback;
    } else {
      // Add new feedback entry
      const newFeedback = {
        academicYear: currentYear,
        date: submissionDate || new Date().toISOString().split("T")[0],
        academicLevels: Array.isArray(AcademicLevels)
          ? AcademicLevels
          : [AcademicLevels],
        feedbackQuestions: FeedbackQuestions.map((question) => ({
          Id: question.Id,
          Question: question.Question,
          responses: question.Responses.filter((r) => r.Count > 0).map(
            (response) => ({
              Option: response.Option,
              Count: 1,
            })
          ),
        })),
        suggestions: Suggestions || "",
        complaints: Complaints || "",
      };
      faculty.feedback.push(newFeedback);
    }

    await faculty.save();

    // Update student feedback record
    const student = await Student.findOne({ Name: studentUsername });
    if (student) {
      const sessionTitle = activeSession.title;
      if (!student.submittedFeedbacks?.includes(sessionTitle)) {
        student.submittedFeedbacks = [
          ...(student.submittedFeedbacks || []),
          sessionTitle,
        ];
        await student.save();
      }
    }

    res.status(200).json({
      message: "Feedback saved successfully",
      faculty: {
        name: faculty.name,
        department: faculty.department,
        year: faculty.year,
        feedbackCount: faculty.feedback.length,
        totalResponses: faculty.totalResponses,
      },
      sessionRecorded: !!student,
    });
  } catch (error) {
    console.error("Error in submit-feedback endpoint:", error.message);
    res
      .status(500)
      .json({ error: "Internal server error", details: error.message });
  }
});



