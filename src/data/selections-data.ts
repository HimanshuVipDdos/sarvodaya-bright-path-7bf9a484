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
      "Daily mock test aur Hindi ki class se mera score bahut acha gya h. Ravindra sir ne jo UP special padhaya wahi paper mei aaya.",
      "Regular CBT practice helped me clear the cutoff easily. Thank you Ravindra Sir and all teachers.",
      "Pehle mujhe GS mei bahut darr lagta tha par yahan ke teachers ke notes se sab cover ho gya h.",
    ],
  },
  {
    exam_name: "UP Police SI (UPSI)",
    category: "UP Police",
    formatRank: (i) => `Selected · Rank ${12 + i * 7} (State)`,
    testimonials: [
      "Ravindra sir ki Mool Vidhi aur Samvidhan ki classes best h yahan. Paper mei seedhe questions mile.",
      "All teachers here explain every topic from basic level. Consistent test series improved my accuracy.",
    ],
  },
  {
    exam_name: "SSC CGL 2024",
    category: "SSC",
    formatRank: (i) => `AIR ${145 + i * 19} · Selected`,
    testimonials: [
      "Maths ke short tricks aur Tier 2 mock test se meri speed kaafi tez ho gyi h.",
      "English comprehension and vocab revision sheets were very helpful for my selection.",
    ],
  },
  {
    exam_name: "SSC GD Constable 2024",
    category: "SSC",
    formatRank: (i) => `Selected · ${138 - (i % 22)}/160`,
    testimonials: [
      "Reasoning aur elementary maths ki daily practice ne mera selection pakka kar diya h.",
      "Weekly marathon classes kept my preparation on track till the exam day.",
    ],
  },
  {
    exam_name: "SSC CHSL 2024",
    category: "SSC",
    formatRank: (i) => `AIR ${210 + i * 23} · LDC/JSA`,
    testimonials: [
      "Tier 1 aur Tier 2 dono ki taiyari saath mei karwayi gyi h. Bahut badhiya experience raha.",
      "Time management in Quantitative Aptitude improved a lot after joining CBT mocks.",
    ],
  },
  {
    exam_name: "UPSSSC PET 2024",
    category: "UPSSSC",
    formatRank: (i) => `${(99.4 - (i % 25) * 0.15).toFixed(2)}%ile · Qualified`,
    testimonials: [
      "DI aur Current Affairs ki classes se 98+ percentile aayi h first attempt mei.",
      "The study material was crisp and easy to revise before the exam.",
    ],
  },
  {
    exam_name: "UPSSSC Lekhpal",
    category: "UPSSSC",
    formatRank: (i) => `Selected · Rank ${28 + i * 9}`,
    testimonials: [
      "Gramin Vikas aur UP GK ka content ekdam exam oriented h. Bahut help mili.",
    ],
  },
  {
    exam_name: "RRB NTPC",
    category: "Railway",
    formatRank: (i) => `Selected · ${86 - (i % 14)}/100 (CBT-2)`,
    testimonials: [
      "Static GK and Reasoning speed drills helped me crack both CBT 1 and CBT 2.",
    ],
  },
  {
    exam_name: "RRB ALP / Technician",
    category: "Railway",
    formatRank: (i) => `Selected · Zone Rank ${19 + i * 6}`,
    testimonials: [
      "Basic Science aur Engineering ke concepts bilkul zero level se samjhaye gye h.",
    ],
  },
  {
    exam_name: "UPPSC RO / ARO",
    category: "UPPSC & Teaching",
    formatRank: (i) => `Qualified · Mains & Final`,
    testimonials: [
      "Hindi 60 marks wala section aur GS test series ne mera score boost kiya h.",
    ],
  },
  {
    exam_name: "UPTET / CTET",
    category: "UPPSC & Teaching",
    formatRank: (i) => `Qualified · ${128 - (i % 20)}/150`,
    testimonials: [
      "Child Development and Pedagogy classes were crystal clear. Cleared in first attempt.",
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
