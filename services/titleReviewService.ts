import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase.ts';
import { Movie, TitleReview, User } from '../types.ts';
import { handleFirestoreError, OperationType } from './firestoreGuard.ts';

const getReviewAuthor = (user?: User | null): { id: string; name: string; avatar: string } => {
  if (auth.currentUser?.uid) {
    const name = (auth.currentUser.displayName || user?.name || 'Streamer').trim().slice(0, 80) || 'Streamer';
    return {
      id: auth.currentUser.uid,
      name,
      avatar: (
        auth.currentUser.photoURL ||
        user?.avatar ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=E50914&color=fff`
      ).slice(0, 600),
    };
  }
  if (user?.id) {
    const cleanId = user.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120) || 'viewer';
    const name = (user.name || 'Viewer').trim().slice(0, 80) || 'Viewer';
    return {
      id: cleanId,
      name,
      avatar: (
        user.avatar ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=27272a&color=fff`
      ).slice(0, 600),
    };
  }
  let guestId = 'guest-reviewer';
  try {
    const saved = localStorage.getItem('geministream_party_participant_id_v1');
    if (saved) {
      guestId = saved;
    } else {
      guestId = `viewer-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('geministream_party_participant_id_v1', guestId);
    }
  } catch {
    // ignore
  }
  const name = `Viewer ${guestId.slice(-4).toUpperCase()}`;
  return {
    id: guestId,
    name,
    avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=27272a&color=fff`,
  };
};

export const subscribeTitleReviews = (
  movieId: string,
  onReviews: (reviews: TitleReview[]) => void
): (() => void) => {
  const cleanMovieId = String(movieId || '').slice(0, 128);
  if (!cleanMovieId) {
    onReviews([]);
    return () => {};
  }
  const path = 'title_reviews';
  const q = query(
    collection(db, 'title_reviews'),
    where('movieId', '==', cleanMovieId),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: TitleReview[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<TitleReview, 'id'>) });
      });
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onReviews(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // non-fatal
      }
      onReviews([]);
    }
  );
};

export const submitTitleReview = async (
  movie: Movie,
  input: { rating: number; text: string; hasSpoiler: boolean },
  user?: User | null
): Promise<TitleReview> => {
  const author = getReviewAuthor(user);
  const cleanText = input.text.trim().slice(0, 600);
  if (!cleanText) {
    throw new Error('Please write a short review before posting.');
  }
  const safeRating = Math.max(1, Math.min(5, Math.round(input.rating || 5)));
  const reviewId = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const payload = {
    movieId: String(movie.id || 'movie').slice(0, 128),
    movieTitle: String(movie.title || 'Untitled').slice(0, 200),
    authorId: author.id.slice(0, 128),
    authorName: author.name.slice(0, 80),
    authorAvatar: author.avatar.slice(0, 600),
    rating: safeRating,
    text: cleanText,
    hasSpoiler: Boolean(input.hasSpoiler),
    createdAt: Date.now(),
  };

  const path = `title_reviews/${reviewId}`;
  try {
    await setDoc(doc(db, 'title_reviews', reviewId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { id: reviewId, ...payload };
};

export const deleteTitleReview = async (reviewId: string): Promise<void> => {
  const path = `title_reviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'title_reviews', reviewId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};
