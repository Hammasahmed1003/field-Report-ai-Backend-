const admin = require("firebase-admin");
const { env } = require("./env");

let firebaseApp = null;

const getFirebaseCredentials = () => {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  }

  if (
    env.FIREBASE_PROJECT_ID &&
    env.FIREBASE_CLIENT_EMAIL &&
    env.FIREBASE_PRIVATE_KEY
  ) {
    return {
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    };
  }

  return null;
};

const getFirebaseAdmin = () => {
  if (firebaseApp) {
    return admin;
  }

  const credentials = getFirebaseCredentials();

  if (!credentials) {
    return null;
  }

  firebaseApp = admin.initializeApp({
    credential: admin.credential.cert(credentials),
  });

  return admin;
};

module.exports = {
  getFirebaseAdmin,
};
