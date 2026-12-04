import type { FirebaseApp } from "firebase/app";
import type { IFirebaseUpload } from "@/types";

/**
 * Cấu hình Firebase dùng chung với app mobile (cấu hình client, không phải bí mật).
 * Có thể ghi đè bằng biến môi trường VITE_FIREBASE_*.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyC3NA4Kn6FluNa30yeoW8u6bI99JHUceEg",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "task-management-a7f60.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "task-management-a7f60",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "task-management-a7f60.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID || "783938483316",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:783938483316:web:2b735cf344a59a46e9cd21",
};

// Tải Firebase khi cần để không làm nặng lần mở trang đầu tiên
let appPromise: Promise<FirebaseApp> | null = null;
const getApp = () =>
  (appPromise ??= import("firebase/app").then(({ initializeApp, getApps }) => getApps()[0] || initializeApp(config)));

/** Đăng nhập Google bằng popup, trả về Firebase ID token để gửi cho backend */
export const getGoogleIdToken = async () => {
  const app = await getApp();
  const { getAuth, GoogleAuthProvider, signInWithPopup, signOut } = await import("firebase/auth");
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  const token = await cred.user.getIdToken();
  // Backend tự cấp phiên riêng → không cần giữ phiên Firebase
  await signOut(auth).catch(() => {});
  return token;
};

/** Tải ảnh lên Firebase Storage (cùng định dạng app mobile lưu vào hồ sơ) */
export const uploadImage = async (file: File, folder: "avatar" | "task" | "project"): Promise<IFirebaseUpload> => {
  const app = await getApp();
  const { getStorage, ref, uploadBytes, getDownloadURL } = await import("firebase/storage");
  const ext = file.name.split(".").pop() || "jpg";
  const fileName = `${folder}_${Date.now()}.${ext}`;
  const storageRef = ref(getStorage(app), `${folder}/${fileName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return {
    secure_url: await getDownloadURL(storageRef),
    public_id: `${folder}/${fileName}`,
    resource_type: "image",
    original_filename: fileName,
  };
};
