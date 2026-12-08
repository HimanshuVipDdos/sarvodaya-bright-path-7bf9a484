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
  "https://images.unsplash.com/photo-1617009762269-c062aaf6b3a0?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1646539741099-7ac3cc927e54?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1609088717321-b91167ef75f7?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1741354035032-eff737bfd35c?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1764740146693-4955d02c98f9?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1682527896065-c457f0245ea8?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1719245309062-f6ef7879a831?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1675664532475-1032d85541c3?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1706953083695-7ce18eae3113?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1700680056842-20d9acc36e91?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1624610260135-8b3504b3ea27?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1706943262473-fc393f495501?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1624610262559-6cb0724ecc3e?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1749017923375-ade9c392cd2f?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1706943262500-491131a6877a?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1582318301544-6e8ad6a98439?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1706943262582-60f570e32b0a?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1706943262259-ffe65cb2bf70?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1716504628084-97224213ca6d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1716504627981-22728cb2d2e2?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1630001603446-585f8a8d5527?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1654436200209-de489ed205df?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1643125370860-58ee7d5a1432?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1749804946005-e0db1140461b?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1680963133694-8903d12554b8?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1693362029321-eb86dc114bc4?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1584081097601-315e1d45a017?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1571260899304-425eee4c7efc?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1517487313006-d80558d7a5cb?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1623631140622-cca64af89fff?auto=format&fit=crop&w=256&q=80",
];

const INDIAN_MALE_PHOTOS = [
  "https://images.unsplash.com/photo-1598096969068-7f52cac10c83?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1617966225168-276b58a35602?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1637589308599-3478cc55510d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1667655699558-8f1b362a67a8?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1632507273499-df468b359d7d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1602477691889-6f6431908965?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1652380276061-2550f4ae3d46?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1633944783507-e68d512ffd4b?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1660982741734-5a7d2730ff28?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1670085182994-6b2edc490ed2?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1495995424756-6a5a3f9e7543?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1667655861998-46fe4c29a4cf?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1604177091072-b7b677a077f6?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1656266724105-302774929dfd?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1561543850-f85d80c4237d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1623053434214-99c44432ce1b?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1667655787062-b675b26d5c4b?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1622100685582-d8542910e078?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1701148998469-5d08ee15fa04?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1622899651911-c40805e787e2?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1625327009034-039a65fa3153?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1629301085063-215c20bae215?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1641564889098-11b2b636593d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1636822698173-44500a18c79d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1615084652567-ab24d324d4c9?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1667996596189-a5e5286af0d2?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1719513684525-8bf8cb5a07d8?auto=format&fit=crop&w=256&q=80",
];

function buildSelections(): SelectionEntry[] {
  const list: SelectionEntry[] = [];
  const total = 780;
  let femalePhotoIdx = 0;
  let malePhotoIdx = 0;

  const usedPhotos = new Set<string>();

  for (let i = 0; i < total; i++) {
    const first = FIRST_NAMES[(i * 7 + 3) % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 11 + 5) % LAST_NAMES.length];
    const template = EXAM_TEMPLATES[i % EXAM_TEMPLATES.length];
    const isFemale = FEMALE_NAMES.has(first);
    let photo_url: string | null = null;
    if (isFemale && femalePhotoIdx < INDIAN_FEMALE_PHOTOS.length) {
      const candidate = INDIAN_FEMALE_PHOTOS[femalePhotoIdx++];
      if (!usedPhotos.has(candidate)) {
        usedPhotos.add(candidate);
        photo_url = candidate;
      }
    } else if (!isFemale && malePhotoIdx < INDIAN_MALE_PHOTOS.length) {
      const candidate = INDIAN_MALE_PHOTOS[malePhotoIdx++];
      if (!usedPhotos.has(candidate)) {
        usedPhotos.add(candidate);
        photo_url = candidate;
      }
    }
    const isFeaturedPhoto = Boolean(photo_url);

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
