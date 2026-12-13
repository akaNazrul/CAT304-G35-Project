import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase.js';

export async function getCareerPaths() {
  const snapshot = await getDocs(collection(db, 'careerPaths'));
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function getLearningResources() {
  const q = query(collection(db, 'learningResources'), where('status', '==', 'published'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function getNewsAndOssItems() {
  const q = query(collection(db, 'newsAndOssItems'), where('status', '==', 'published'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}