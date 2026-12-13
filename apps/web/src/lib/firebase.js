// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCSYSB641Xul3GnBcOnndqWGVQxrCiJ7lk",
  authDomain: "cat304-project-y3s1.firebaseapp.com",
  projectId: "cat304-project-y3s1",
  storageBucket: "cat304-project-y3s1.firebasestorage.app",
  messagingSenderId: "537809546408",
  appId: "1:537809546408:web:90825763994fec0af6669d",
  measurementId: "G-WYMW3S5H01"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);