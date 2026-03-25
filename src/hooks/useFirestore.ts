import { useState, useEffect } from 'react';
import { 
  collection, query, onSnapshot, addDoc, 
  updateDoc, deleteDoc, doc, QueryConstraint
} from 'firebase/firestore';
import { db } from '../firebase';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

export function useFirestore<T>(collectionName: string, ...queryConstraints: QueryConstraint[]) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, collectionName), ...queryConstraints);
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items: T[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as any));
      setData(items);
      setLoading(false);
    }, (err: any) => {
      console.error(`Error fetching ${collectionName}:`, err);
      if (err.code === 'permission-denied') {
        try {
          handleFirestoreError(err, OperationType.LIST, collectionName);
        } catch (e: any) {
          setError(e.message);
        }
      } else {
        setError(err.message);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [collectionName, JSON.stringify(queryConstraints)]);

  const add = async (item: Omit<T, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, collectionName), item);
      return docRef.id;
    } catch (err: any) {
      console.error(`Error adding to ${collectionName}:`, err);
      if (err.code === 'resource-exhausted') {
        setError('تم تجاوز حصة الاستخدام اليومية لقاعدة البيانات. يرجى المحاولة لاحقاً.');
      } else if (err.code === 'permission-denied') {
        handleFirestoreError(err, OperationType.CREATE, collectionName);
      }
      throw err;
    }
  };

  const update = async (id: string, item: Partial<T>) => {
    try {
      const docRef = doc(db, collectionName, id);
      await updateDoc(docRef, item as any);
    } catch (err: any) {
      console.error(`Error updating ${collectionName}:`, err);
      if (err.code === 'resource-exhausted') {
        setError('تم تجاوز حصة الاستخدام اليومية لقاعدة البيانات. يرجى المحاولة لاحقاً.');
      } else if (err.code === 'permission-denied') {
        handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${id}`);
      }
      throw err;
    }
  };

  const remove = async (id: string) => {
    try {
      const docRef = doc(db, collectionName, id);
      await deleteDoc(docRef);
    } catch (err: any) {
      console.error(`Error deleting from ${collectionName}:`, err);
      if (err.code === 'resource-exhausted') {
        setError('تم تجاوز حصة الاستخدام اليومية لقاعدة البيانات. يرجى المحاولة لاحقاً.');
      } else if (err.code === 'permission-denied') {
        handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${id}`);
      }
      throw err;
    }
  };

  return { data, loading, error, add, update, remove };
}
