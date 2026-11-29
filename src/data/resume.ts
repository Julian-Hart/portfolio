// Every piece of portfolio content lives here, so the arcade screens, the
// screen-reader version and anything else read from one place.

export const PROFILE = {
  name: "Julian Hart",
  title: "Software Engineer",
  location: "Storrs, CT",
  email: "julianja.hart@gmail.com",
  github: "https://github.com/Julian-Hart",
  linkedin: "https://www.linkedin.com/in/julian-hart-96282a286/",
  resumeUrl: "/Julian-Hart-Resume.pdf",
  resumeFileName: "Julian-Hart-Resume.pdf",
  bio: [
    "Computer science student at the University of Connecticut, concentrating in algorithms and theory.",
    "Right now I research trusted-node architectures for quantum key distribution networks, and build UAV anomaly detection and diagnostics as an R&D software engineer at Belcan.",
    "Before that I shipped media APIs and data pipelines at Disney, rebuilt remote-access tooling at IPC Systems, and co-founded CheckUP, a mental health SaaS platform.",
  ],
};

export const EDUCATION = {
  school: "University of Connecticut",
  degree: "B.S. in Computer Science",
  concentration: "Algorithms and Theory",
  graduation: "2027",
  location: "Storrs, CT",
};

export interface Job {
  role: string;
  company: string;
  dates: string;
  short: string; // compact label for narrow list rows
  bullets: string[];
}

export const EXPERIENCE: Job[] = [
  {
    role: "Quantum Computing Research Assistant",
    company: "University of Connecticut",
    dates: "Sep 2026 - Present",
    short: "Quantum Research",
    bullets: [
      "Researching standardized trusted-node architectures for QKD networks, where intermediate nodes relay keys between distant endpoints.",
      "Building a simulator to model multi-hop key relay across trusted nodes.",
    ],
  },
  {
    role: "R&D Software Engineer - UAV Anomaly Detection & Diagnostic",
    company: "Belcan",
    dates: "Sep 2026 - Present",
    short: "UAV R&D Engineer",
    bullets: [
      "Collaborated with a multidisciplinary engineering team (ME, ECE, CSE, MDE) to develop anomaly detection and fault isolation analytics for UAV health monitoring.",
      "Formulated a Design of Experiments (DOE) to induce and measure controlled hardware variations, such as rotor imbalance, to train and validate diagnostic algorithms.",
      "Designed predictive data models to monitor power, propulsion, and flight control systems, identifying critical operational faults to improve UAV safety and reliability.",
      "Architected a centralized UAV fleet dashboard to visualize real-time telemetry data, execute forward-prediction models, and report critical fault information for predictive maintenance.",
    ],
  },
  {
    role: "Software Engineering Intern",
    company: "The Walt Disney Company",
    dates: "Jun 2026 - Aug 2026",
    short: "SWE Intern",
    bullets: [
      "Managed APIs using Java and Spring Boot to power live and on-demand media distribution for Disney+, ESPN+, Hulu, and more, ensuring reliable content delivery for over 10 million active users.",
      "Engineered automated data pipelines leveraging AWS (S3, ECS, and Java-based Lambdas) to securely streamline the media data flow between external content providers and end consumers.",
      "Worked on a centralized observability dashboard using TypeScript to track real-time service uptime, providing immediate visibility into the health and performance of the backend infrastructure.",
      "Created a new automated workflow for the product team to make changes without needing engineer input.",
    ],
  },
  {
    role: "Software Engineering Intern",
    company: "IPC Systems",
    dates: "Jun 2025 - Dec 2025",
    short: "SWE Intern",
    bullets: [
      "Refactored the legacy turret remoting system to use the WAMPD protocol, replacing direct TCP communication and migrating the API layer from C++ to TypeScript within a Tauri architecture.",
      "Replaced screenshot-based monitoring with VNC integration in Vue + Tauri, enabling interactive remote access and cutting latency by 60%.",
      "Implemented remote diagnostic command execution via WAMPD SSH, allowing real-time feedback and control through a TypeScript-based frontend.",
    ],
  },
  {
    role: "Web Development Intern",
    company: "University of Connecticut",
    dates: "Sep 2024 - May 2026",
    short: "Web Dev Intern",
    bullets: [
      "Designed and maintained backend architecture for university websites, ensuring uptime and handling more than 1000 daily visitors.",
      "Engineered and optimized RESTful API endpoints, increasing site speed and reliability.",
      "Automated data migration processes from Airtable using Python, reducing manual effort by 5 hours weekly.",
    ],
  },
  {
    role: "Co-Founder / Front End Software Engineer",
    company: "CheckUP LLC",
    dates: "Jun 2024 - May 2026",
    short: "Co-Founder",
    bullets: [
      "Developed core user-facing features for a mental health SaaS platform, enabling seamless user registration and activity tracking.",
      "Partnered with the back-end team to integrate user data and authentication using Clerk, improving onboarding efficiency by 80%.",
      "Designed and built responsive user interfaces with React and Tailwind CSS, ensuring WCAG 2.1 accessibility compliance and smooth cross-device performance.",
      "Spearheaded the platform's UX/UI design process, ensuring a smooth and enjoyable user journey.",
    ],
  },
];

export interface Project {
  title: string;
  summary: string;
  details: string;
  tech: string[];
  repo?: string;
}

export const PROJECTS: Project[] = [
  {
    title: "Pneumonia Classifier",
    summary: "CNN that detects pneumonia in chest X-rays",
    details:
      "Built and trained a convolutional neural network (CNN) in PyTorch to detect pneumonia from chest X-ray images with high accuracy, served through a Flask API.",
    tech: ["Python", "PyTorch", "Flask", "Albumentations", "Pillow"],
    repo: "https://github.com/Julian-Hart/Pneumonia-Classifier",
  },
  {
    title: "Encryption Library",
    summary: "AES + RSA encryption written in C",
    details:
      "Built a modular encryption library in C, implementing secure AES and RSA algorithms for symmetric and asymmetric encryption, with a CLI for encrypting and decrypting files.",
    tech: ["C", "AES", "RSA", "Memory Management"],
  },
  {
    title: "Video Meeting App",
    summary: "Real-time meetings for 50 concurrent users",
    details:
      "Developed a scalable meeting application using Next.js and TypeScript, supporting up to 50 concurrent users with seamless cross-platform functionality.",
    tech: ["Next.js", "TypeScript", "Tailwind", "Clerk", "Stream"],
    repo: "https://github.com/Julian-Hart/Connect-Live",
  },
];

export interface SkillGroup {
  name: string;
  items: string[];
}

export const SKILLS: SkillGroup[] = [
  {
    name: "Languages",
    items: ["Java", "JavaScript", "TypeScript", "Python", "C", "C++", "SQL", "Assembly (RISC-V)"],
  },
  {
    name: "Frameworks & Libraries",
    items: [
      "React", "Next.js", "Node.js", "Express.js", "Redux", "Tailwind CSS", "Bootstrap",
      "Flask", "PyTorch", "scikit-learn", "TensorFlow", "Pandas", "NumPy", "Matplotlib",
    ],
  },
  {
    name: "Databases & Cloud",
    items: ["MongoDB", "PostgreSQL", "AWS (EC2, S3, Lambda)", "RESTful APIs", "GraphQL"],
  },
  {
    name: "Developer Tools",
    items: ["Git", "GitHub", "Linux (Ubuntu)", "Docker", "Postman", "VS Code"],
  },
  {
    name: "Core Competencies",
    items: [
      "Algorithms & Data Structures", "Machine Learning & AI", "Deep Learning", "Computer Vision",
      "Model Deployment", "Cross-Platform Development", "System Design", "Accessibility (WCAG 2.1)",
      "Agile / Scrum",
    ],
  },
];
