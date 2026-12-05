export interface SelectionEntry {
  id: string;
  student_name: string;
  exam_name: string;
  rank_or_marks: string;
  testimonial?: string | null;
  category: "UP Police" | "SSC" | "UPSSSC" | "Railway" | "UPPSC & Teaching";
}

const FIRST_NAMES = [
  "Aarav", "Abhishek", "Aditya", "Ajay", "Akash", "Alok", "Aman", "Amit", "Ankit", "Ankur",
  "Anshul", "Anurag", "Arjun", "Arpit", "Ashish", "Ashutosh", "Atul", "Avinash", "Ayush", "Bhavesh",
  "Chandan", "Deepak", "Devendra", "Dheeraj", "Divya", "Gaurav", "Harsh", "Harshit", "Hemant", "Himanshu",
  "Jatin", "Kajal", "Kamlesh", "Kapil", "Karan", "Kartik", "Komal", "Kunal", "Lalit", "Lokesh",
  "Manish", "Mayank", "Mohit", "Mukesh", "Neha", "Nikhil", "Nitin", "Pankaj", "Pawan", "Pooja",
  "Pradeep", "Prashant", "Praveen", "Priya", "Rahul", "Rajat", "Rajesh", "Rakesh", "Rishabh", "Rohan",
  "Rohit", "Sachin", "Sagar", "Sahil", "Sandeep", "Sanjay", "Saurabh", "Shivam", "Shubham", "Siddharth",
  "Soniya", "Sumit", "Suresh", "Surya", "Tarun", "Tushar", "Uday", "Vaibhav", "Varun", "Vikas",
  "Vikram", "Vinay", "Vipin", "Vishal", "Vivek", "Yash", "Yogesh", "Aarti", "Anjali", "Archana",
  "Bhavna", "Garima", "Jyoti", "Kavita", "Khushi", "Kiran", "Meenakshi", "Monika", "Muskan", "Nandini",
  "Nidhi", "Nikita", "Pallavi", "Payal", "Preeti", "Priyanka", "Rachna", "Radhika", "Rashmi", "Ritu",
  "Roshni", "Sakshi", "Sapna", "Shalini", "Sheetal", "Shikha", "Shivani", "Shruti", "Simran", "Sneha",
  "Swati", "Vandana", "Varsha", "Yogita",
];

const LAST_NAMES = [
  "Sharma", "Verma", "Yadav", "Gupta", "Singh", "Chauhan", "Tomar", "Solanki", "Rajput", "Patel",
  "Mishra", "Tiwari", "Pandey", "Dubey", "Shukla", "Tripathi", "Chaturvedi", "Dixit", "Pathak", "Joshi",
  "Agarwal", "Bansal", "Mittal", "Jain", "Garg", "Singhal", "Rathore", "Parihar", "Sisodia", "Kushwah",
  "Shakya", "Maurya", "Saini", "Prajapati", "Vishwakarma", "Pal", "Baghel", "Lodhi", "Kashyap", "Gautam",
  "Chaudhary", "Malik", "Bhati", "Nagar", "Thakur", "Saxena", "Srivastava", "Nigam", "Awasthi", "Kulshrestha",
];

interface ExamTemplate {
  exam_name: string;
  category: SelectionEntry["category"];
  formatRank: (idx: number) => string;
  testimonials: string[];
}

const EXAM_TEMPLATES: ExamTemplate[] = [
  {
    exam_name: "UP Police Constable 2024",
    category: "UP Police",
    formatRank: (i) => {
      const marks = 248 - (i % 38);
      return `Selected · ${marks}/300 Marks`;
    },
    testimonials: [
      "Daily mock tests and Hindi grammar sessions at Sarvodaya Adhyeta helped me clear the cutoff comfortably.",
      "GS and UP Special notes were crisp and directly matched the exam pattern.",
      "Regular OMR & CBT practice removed my exam fear completely.",
    ],
  },
  {
    exam_name: "UP Police SI (UPSI)",
    category: "UP Police",
    formatRank: (i) => `Selected · Rank ${12 + i * 7} (State)`,
    testimonials: [
      "Mool Vidhi and Constitution classes were the game changer for my UPSI selection.",
      "Consistent test series analysis improved my accuracy from 72% to 91%.",
    ],
  },
  {
    exam_name: "SSC CGL 2024",
    category: "SSC",
    formatRank: (i) => `AIR ${145 + i * 19} · Selected`,
    testimonials: [
      "Maths short tricks and Tier-2 mock drills boosted my speed tremendously.",
      "English comprehension and vocab revision sheets were super helpful.",
    ],
  },
  {
    exam_name: "SSC GD Constable 2024",
    category: "SSC",
    formatRank: (i) => `Selected · ${138 - (i % 22)}/160`,
    testimonials: [
      "Focused reasoning and elementary maths practice got me into CAPF.",
      "Weekly marathon classes kept my preparation on track.",
    ],
  },
  {
    exam_name: "SSC CHSL 2024",
    category: "SSC",
    formatRank: (i) => `AIR ${210 + i * 23} · LDC/JSA`,
    testimonials: [
      "Tier-1 and Tier-2 integrated preparation made all the difference.",
      "Time management in Quantitative Aptitude improved after joining CBT mocks.",
    ],
  },
  {
    exam_name: "UPSSSC PET 2024",
    category: "UPSSSC",
    formatRank: (i) => `${(99.4 - (i % 25) * 0.15).toFixed(2)}%ile · Qualified`,
    testimonials: [
      "DI (Data Interpretation) and Current Affairs sessions were spot-on.",
      "Scored 98+ percentile in first attempt with Sarvodaya Adhyeta's guidance.",
    ],
  },
  {
    exam_name: "UPSSSC Lekhpal",
    category: "UPSSSC",
    formatRank: (i) => `Selected · Rank ${28 + i * 9}`,
    testimonials: [
      "Gramin Vikas and UP GK coverage was unmatched.",
    ],
  },
  {
    exam_name: "RRB NTPC",
    category: "Railway",
    formatRank: (i) => `Selected · ${86 - (i % 14)}/100 (CBT-2)`,
    testimonials: [
      "Static GK and Reasoning speed drills helped me crack both CBT-1 and CBT-2.",
    ],
  },
  {
    exam_name: "RRB ALP / Technician",
    category: "Railway",
    formatRank: (i) => `Selected · Zone Rank ${19 + i * 6}`,
    testimonials: [
      "Basic Science & Engineering concepts were taught from zero level.",
    ],
  },
  {
    exam_name: "UPPSC RO / ARO",
    category: "UPPSC & Teaching",
    formatRank: (i) => `Qualified · Mains & Final`,
    testimonials: [
      "Hindi 60-marks section and GS test series gave me a huge edge.",
    ],
  },
  {
    exam_name: "UPTET / CTET",
    category: "UPPSC & Teaching",
    formatRank: (i) => `Qualified · ${128 - (i % 20)}/150`,
    testimonials: [
      "Child Development & Pedagogy classes were crystal clear.",
    ],
  },
];

function buildSelections(): SelectionEntry[] {
  const list: SelectionEntry[] = [];
  const total = 220;

  for (let i = 0; i < total; i++) {
    const first = FIRST_NAMES[(i * 7 + 3) % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 11 + 5) % LAST_NAMES.length];
    const template = EXAM_TEMPLATES[i % EXAM_TEMPLATES.length];
    const testimonial =
      i % 3 === 0 ? template.testimonials[i % template.testimonials.length] : null;

    list.push({
      id: `sel-${i + 1}`,
      student_name: `${first} ${last}`,
      exam_name: template.exam_name,
      rank_or_marks: template.formatRank(i),
      testimonial,
      category: template.category,
    });
  }

  return list;
}

export const CURATED_SELECTIONS: SelectionEntry[] = buildSelections();
