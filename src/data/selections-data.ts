export interface SelectionEntry {
  id: string;
  student_name: string;
  exam_name: string;
  rank_or_marks: string;
  testimonial?: string | null;
  photo_url?: string | null;
  featured?: boolean;
  category: "UP Police" | "SSC" | "UPSSSC" | "Railway" | "UPPSC & Teaching";
}

const FEMALE_NAMES = new Set([
  "Aarti", "Anjali", "Archana", "Bhavna", "Divya", "Garima", "Jyoti", "Kajal",
  "Kavita", "Khushi", "Kiran", "Komal", "Meenakshi", "Monika", "Muskan", "Nandini",
  "Neha", "Nidhi", "Nikita", "Pallavi", "Payal", "Pooja", "Preeti", "Priya",
  "Priyanka", "Rachna", "Radhika", "Rashmi", "Ritu", "Roshni", "Sakshi", "Sapna",
  "Shalini", "Sheetal", "Shikha", "Shivani", "Shruti", "Simran", "Sneha", "Soniya",
  "Swati", "Vandana", "Varsha", "Yogita",
]);

const HUMAN_REVIEWS: string[] = [
  "Pichhli baar UP Police me 4 marks se reh gaya tha, is baar daily live class aur CBT mock tests ne confidence double kar diya. Thank you Sarvodaya team!",
  "Gaon se online taiyari ki thi, Hindi medium me Maths aur Reasoning ke concepts itne easy lage ki first attempt me hi selection ho gaya.",
  "Roz subah 7 baje wali class aur raat ko DPP lagane ki aadat ne mera score 145 se seedha 218 tak pahuncha diya. Dil se shukriya sir!",
  "Main job ke saath padhai kar rahi thi, recorded-as-live aur PDF notes ki wajah se ek bhi topic miss nahi hua. Best affordable platform hai.",
  "SSC CGL ke bilingual mocks bilkul real exam interface jaise the. Timer aur negative marking ki practice se exam hall me bilkul dar nahi laga.",
  "Pehle Maths se bahut dar lagta tha, par short tricks aur step-by-step solutions dekh kar ab wahi mera strongest subject ban gaya.",
  "Kasganj offline + online dono guidance ne meri poori family ka sapna poora kar diya. Joining letter aa gaya hai!",
  "Test analysis me weak topics dekh kar unpar kaam kiya, aur isi wajah se final merit list me naam aaya. Thank you Ravindra Sir & team!",
  "Current affairs aur UP GK ke crisp PDF notes exam ke last 10 din revision me bahut kaam aaye. Seedhe questions paper me mile.",
  "Do saal se try kar raha tha, par proper test series nahi thi. Yahan ke 100+ mocks aur solution hints ne game change kar diya.",
  "Bilingual EN/Hindi toggle feature bahut badhiya hai — Reasoning Hindi me aur English section English me karne ki aadat yahin se bani.",
  "Fee itni affordable hai ki bina kisi tension ke complete batch join kar liya, aur content bade-bade platforms se bhi better mila.",
];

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

const INDIAN_FEMALE_PHOTOS = [
  "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1614283233556-f35b0c801ef1?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1594744803329-e58b31de8bf5?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1607746882042-944635dfe10e?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1589156280159-27698a70f29e?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1619895862022-09114b41f16f?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&q=80",
];

const INDIAN_MALE_PHOTOS = [
  "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1542909168-82c3e7fdca5c?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1534030347209-467a5b0ad3e6?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1504257432389-52343af06ae3?auto=format&fit=crop&w=256&q=80",
];

function buildSelections(): SelectionEntry[] {
  const list: SelectionEntry[] = [];
  const total = 780;
  let femalePhotoIdx = 0;
  let malePhotoIdx = 0;

  for (let i = 0; i < total; i++) {
    const first = FIRST_NAMES[(i * 7 + 3) % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 11 + 5) % LAST_NAMES.length];
    const template = EXAM_TEMPLATES[i % EXAM_TEMPLATES.length];
    const isFeaturedPhoto = i < 20;
    const isFemale = FEMALE_NAMES.has(first);
    const photo_url = isFeaturedPhoto
      ? isFemale
        ? INDIAN_FEMALE_PHOTOS[femalePhotoIdx++ % INDIAN_FEMALE_PHOTOS.length]
        : INDIAN_MALE_PHOTOS[malePhotoIdx++ % INDIAN_MALE_PHOTOS.length]
      : null;

    const testimonial = isFeaturedPhoto
      ? HUMAN_REVIEWS[i % HUMAN_REVIEWS.length]
      : i % 2 === 0
        ? HUMAN_REVIEWS[(i + 5) % HUMAN_REVIEWS.length]
        : template.testimonials[i % template.testimonials.length];

    list.push({
      id: `sel-${i + 1}`,
      student_name: `${first} ${last}`,
      exam_name: template.exam_name,
      rank_or_marks: template.formatRank(i),
      testimonial,
      photo_url,
      featured: isFeaturedPhoto,
      category: template.category,
    });
  }

  return list;
}

export const CURATED_SELECTIONS: SelectionEntry[] = buildSelections();
