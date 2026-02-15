import { initializeApp } from "firebase/app";
import {
  getFirestore,
  arrayRemove,
  doc,
  deleteDoc,
  getDoc,
  setDoc,
  updateDoc,
  arrayUnion,
  collection,
  addDoc,
  query,
  where,
  onSnapshot,
  getDocs,
  serverTimestamp
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyC8dl4TFqZuyu_DhLtajK3GYVq-Oc5v7zw",
  authDomain: "friend-recommend-272a3.firebaseapp.com",
  projectId: "friend-recommend-272a3",
  storageBucket: "friend-recommend-272a3.firebasestorage.app",
  messagingSenderId: "654462284195",
  appId: "1:654462284195:web:f9febd2782ea80bf212a16"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const root = document.getElementById("app");

root.innerHTML = `
  <div id="authSection">
    <h4>Login Step</h4>
    <button id="loginBtn">Login on Website</button>

    <h4>Paste Your UID (one time only)</h4>
    <input id="manualUid" placeholder="Paste UID here" />
    <button id="saveUid">Save UID</button>
  </div>


  <div id="mainSection" style="display:none;">
    <button id="logoutBtn" style="float:right;">Logout</button>

    <h3>Add Friend</h3>
    <input id="friendEmail" placeholder="Friend email" />
    <button id="addFriend">Add Friend</button>

    <h4>Your Friends</h4>
    <div id="friendsList"></div>

    <h3>Recommend Current Video</h3>
    <div id="sendToList"></div>
    <button id="recommendBtn">Send Recommendation</button>


    <h3>Received Recommendations</h3>
    <button id="clearRecommendations">Clear All</button>
    <div id="recommendations"></div>
  </div>
`;

/* DOM AFTER HTML */
const clearRecommendationsBtn = document.getElementById("clearRecommendations");
const manualUidInput = document.getElementById("manualUid");
const saveUidBtn = document.getElementById("saveUid");
const loginBtn = document.getElementById("loginBtn");
const logoutBtn = document.getElementById("logoutBtn");
const mainSection = document.getElementById("mainSection");
const authSection = document.getElementById("authSection");
const addFriendBtn = document.getElementById("addFriend");
const recommendBtn = document.getElementById("recommendBtn");
const friendEmailInput = document.getElementById("friendEmail");
const recommendationsDiv = document.getElementById("recommendations");
const friendsListDiv = document.getElementById("friendsList");
const sendToListDiv = document.getElementById("sendToList");

let currentUser = null;
let unsubscribeRecommendations = null;

clearRecommendationsBtn.onclick = async () => {
  if (!currentUser) return;

  const q = query(
    collection(db, "recommendations"),
    where("to", "==", currentUser.uid)
  );

  const snapshot = await getDocs(q);

  for (const docSnap of snapshot.docs) {
    await deleteDoc(doc(db, "recommendations", docSnap.id));
  }

  alert("All recommendations cleared.");
};

/* LOGIN */
loginBtn.onclick = () => {
  chrome.tabs.create({
    url: "https://friend-recommend-272a3.web.app"
  });
};
saveUidBtn.onclick = () => {
  const uid = manualUidInput.value.trim();
  if (!uid) return alert("Paste your UID first.");

  chrome.storage.local.set({ uid }, () => {
    alert("UID saved. Reload extension.");
    location.reload();
  });
};

/* LOGOUT */
logoutBtn.onclick = () => {
  chrome.storage.local.remove("uid", () => {
    currentUser = null;
    mainSection.style.display = "none";
    authSection.style.display = "block";
  });
};


/* CHECK LOCAL SESSION */
function checkSession() {
  chrome.storage.local.get(["uid"], async (result) => {
    if (!result.uid) return;

    const uid = result.uid;

    currentUser = { uid };

    authSection.style.display = "none";
    mainSection.style.display = "block";

    listenForRecommendations(uid);
    loadFriends(uid);
  });
}


checkSession();

/* LOAD FRIENDS */
async function loadFriends(uid) {
  const userDoc = await getDoc(doc(db, "users", uid));
  const friends = userDoc.data()?.friends || [];

  friendsListDiv.innerHTML = "";
  sendToListDiv.innerHTML = "";

  for (const friendId of friends) {
    const friendDoc = await getDoc(doc(db, "users", friendId));
    if (!friendDoc.exists()) continue;

    const friendEmail = friendDoc.data().email;

    /* FRIEND LIST */
    const wrapper = document.createElement("div");
    wrapper.style.display = "flex";
    wrapper.style.justifyContent = "space-between";
    wrapper.style.marginBottom = "6px";

    const emailSpan = document.createElement("span");
    emailSpan.innerText = friendEmail;

    const deleteBtn = document.createElement("button");
    deleteBtn.innerText = "❌";

    deleteBtn.onclick = async () => {
      await updateDoc(doc(db, "users", uid), {
        friends: arrayRemove(friendId)
      });
      loadFriends(uid);
    };

    wrapper.appendChild(emailSpan);
    wrapper.appendChild(deleteBtn);
    friendsListDiv.appendChild(wrapper);

    /* CHECKBOX SEND LIST */
    const checkboxWrapper = document.createElement("div");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = friendId;

    const label = document.createElement("label");
    label.innerText = " " + friendEmail;

    checkboxWrapper.appendChild(checkbox);
    checkboxWrapper.appendChild(label);

    sendToListDiv.appendChild(checkboxWrapper);
  }
}

/* ADD FRIEND */
addFriendBtn.onclick = async () => {
  if (!currentUser) return alert("Login first");

  const email = friendEmailInput.value.trim();
  if (!email) return;

  const q = query(collection(db, "users"), where("email", "==", email));
  const snapshot = await getDocs(q);

  if (snapshot.empty) {
    alert("User not found");
    return;
  }

  const friendId = snapshot.docs[0].id;

  await updateDoc(doc(db, "users", currentUser.uid), {
    friends: arrayUnion(friendId)
  });

  alert("Friend added");
  loadFriends(currentUser.uid);
};

/* RECOMMEND VIDEO */
recommendBtn.onclick = async () => {
  if (!currentUser) return alert("Login first");

  const checkboxes = sendToListDiv.querySelectorAll("input[type='checkbox']");
  const selectedFriends = Array.from(checkboxes)
    .filter(cb => cb.checked)
    .map(cb => cb.value);

  if (selectedFriends.length === 0) {
    return alert("Select at least one friend.");
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  const video = await chrome.tabs.sendMessage(tab.id, {
    type: "GET_VIDEO"
  });

  if (!video) {
    alert("Open a YouTube video first.");
    return;
  }

  for (const friendId of selectedFriends) {
    await addDoc(collection(db, "recommendations"), {
      from: currentUser.uid,
      to: friendId,
      ...video,
      createdAt: serverTimestamp()
    });
  }

  checkboxes.forEach(cb => cb.checked = false);

  alert(`Sent to ${selectedFriends.length} friend(s)!`);
};

/* LISTEN FOR RECOMMENDATIONS */
function listenForRecommendations(uid) {
  const q = query(collection(db, "recommendations"), where("to", "==", uid));

  unsubscribeRecommendations = onSnapshot(q, (snapshot) => {
    recommendationsDiv.innerHTML = "";

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();

      const div = document.createElement("div");
      div.style.marginBottom = "10px";
      div.innerHTML = `
        <img src="${data.thumbnail}" width="120"/>
        <div>${data.title}</div>
      `;

      div.onclick = () => chrome.tabs.create({ url: data.url });

      recommendationsDiv.appendChild(div);
    });
  });
}
