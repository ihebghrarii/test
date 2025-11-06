// ============================================
// VARIABLES GLOBALES
// ============================================
let currentUser = null
let currentStreamId = null
let db = null
let auth = null
let firebase = null // Declare the firebase variable

// ============================================
// INITIALISATION
// ============================================
document.addEventListener("DOMContentLoaded", () => {
  firebase = window.firebase
  if (!firebase || !firebase.firestore) {
    console.log("[v0] Firebase not ready, waiting...")
    setTimeout(() => {
      location.reload()
    }, 1000)
    return
  }

  db = firebase.firestore()
  auth = firebase.auth()

  const urlParams = new URLSearchParams(window.location.search)
  currentStreamId = urlParams.get("streamId")

  console.log("[v0] Stream ID from URL:", currentStreamId)

  if (!currentStreamId) {
    console.log("[v0] No stream ID provided")
    alert("Erreur: Aucun stream spécifié")
    window.location.href = "employee-dashboard.html"
    return
  }

  initializeTasksPage()
})

async function initializeTasksPage() {
  auth.onAuthStateChanged(async (user) => {
    console.log("[v0] Auth state changed, user:", user ? user.email : "null")

    if (!user) {
      console.log("[v0] No user, redirecting to login")
      window.location.href = "index.html"
      return
    }

    currentUser = user

    try {
      const userDoc = await db.collection("users").doc(user.uid).get()
      if (userDoc.exists) {
        const userData = userDoc.data()
        console.log("[v0] User data loaded:", userData.name)

        const userNameElement = document.getElementById("userName")
        const userDepartmentElement = document.getElementById("userDepartment")

        if (userNameElement) {
          userNameElement.textContent = userData.name
        }
        if (userDepartmentElement) {
          userDepartmentElement.textContent = userData.department
        }

        const streamDoc = await db.collection("streams").doc(currentStreamId).get()
        if (!streamDoc.exists) {
          alert("Stream non trouvé")
          window.location.href = "employee-dashboard.html"
          return
        }

        const streamData = streamDoc.data()
        if (streamData.userId !== user.uid) {
          console.log("[v0] Stream does not belong to current user")
          alert("Vous n'avez pas accès à ce stream")
          window.location.href = "employee-dashboard.html"
          return
        }

        loadStreamDetails()
        loadTasks()
      } else {
        console.log("[v0] User document not found")
        window.location.href = "index.html"
      }
    } catch (error) {
      console.error("[v0] Erreur lors de l'initialisation:", error)
    }
  })
}

// ============================================
// CHARGEMENT DES DÉTAILS DU STREAM
// ============================================
async function loadStreamDetails() {
  try {
    const streamDoc = await db.collection("streams").doc(currentStreamId).get()
    if (streamDoc.exists) {
      const stream = streamDoc.data()
      const streamTitleElement = document.getElementById("streamTitle")
      if (streamTitleElement) {
        streamTitleElement.textContent = `Tâches - ${stream.title}`
      }
    }
  } catch (error) {
    console.error("[v0] Erreur lors du chargement du stream:", error)
  }
}

// ============================================
// GESTION DES BOUTONS
// ============================================
document.addEventListener("DOMContentLoaded", () => {
  const backBtn = document.getElementById("backBtn")
  if (backBtn) {
    backBtn.addEventListener("click", () => {
      window.location.href = "employee-dashboard.html"
    })
  }

  const addTaskBtn = document.getElementById("addTaskBtn")
  if (addTaskBtn) {
    addTaskBtn.addEventListener("click", () => {
      document.getElementById("taskForm").style.display = "block"
    })
  }

  const cancelTaskBtn = document.getElementById("cancelTaskBtn")
  if (cancelTaskBtn) {
    cancelTaskBtn.addEventListener("click", () => {
      document.getElementById("taskForm").style.display = "none"
      document.getElementById("newTaskForm").reset()
    })
  }

  const logoutBtn = document.getElementById("logoutBtn")
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      auth.signOut()
    })
  }
})

// ============================================
// CRÉATION DE TÂCHE
// ============================================
document.addEventListener("DOMContentLoaded", () => {
  const newTaskForm = document.getElementById("newTaskForm")
  if (newTaskForm) {
    newTaskForm.addEventListener("submit", async (e) => {
      e.preventDefault()
      const title = document.getElementById("taskTitle").value
      const description = document.getElementById("taskDescription").value
      const startDate = document.getElementById("taskStartDate").value
      const endDate = document.getElementById("taskEndDate").value
      const status = document.getElementById("taskStatus").value

      if (!currentStreamId) {
        alert("Erreur: Aucun stream sélectionné")
        return
      }

      if (!db) {
        alert("Erreur: Base de données non initialisée")
        return
      }

      try {
        console.log("[v0] Adding task with streamId:", currentStreamId)
        await db.collection("tasks").add({
          streamId: currentStreamId,
          title: title,
          description: description,
          startDate: firebase.firestore.Timestamp.fromDate(new Date(startDate)),
          endDate: firebase.firestore.Timestamp.fromDate(new Date(endDate)),
          status: status,
          notes: "",
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        })

        const streamRef = db.collection("streams").doc(currentStreamId)
        const streamDoc = await streamRef.get()
        const currentCount = streamDoc.data().tasksCount || 0
        await streamRef.update({
          tasksCount: currentCount + 1,
        })

        document.getElementById("taskForm").style.display = "none"
        document.getElementById("newTaskForm").reset()
        alert("Tâche ajoutée avec succès !")
        loadTasks()
      } catch (error) {
        console.error("[v0] Error adding task:", error)
        alert("Erreur: " + error.message)
      }
    })
  }
})

// ============================================
// CHARGEMENT DES TÂCHES
// ============================================
async function loadTasks() {
  try {
    const snapshot = await db.collection("tasks").where("streamId", "==", currentStreamId).get()

    const tasksTableBody = document.getElementById("tasksTableBody")
    if (!tasksTableBody) return

    tasksTableBody.innerHTML = ""

    if (snapshot.empty) {
      const emptyRow = document.createElement("tr")
      emptyRow.innerHTML =
        '<td colspan="6" style="text-align: center; color: #999; padding: 20px;">Aucune tâche pour le moment.</td>'
      tasksTableBody.appendChild(emptyRow)
      return
    }

    const tasks = snapshot.docs
      .map((doc) => {
        const data = doc.data()
        return {
          id: doc.id,
          ...data,
          createdAt: data.createdAt ? data.createdAt.toDate() : new Date(0),
          startDate: data.startDate ? data.startDate.toDate() : null,
          endDate: data.endDate ? data.endDate.toDate() : null,
          updatedAt: data.updatedAt ? data.updatedAt.toDate() : null,
        }
      })
      .sort((a, b) => b.createdAt - a.createdAt)

    tasks.forEach((task) => {
      const taskRow = createTaskRow(task)
      tasksTableBody.appendChild(taskRow)
    })
  } catch (error) {
    console.error("[v0] Erreur lors du chargement des tâches:", error)
  }
}

// ============================================
// CRÉATION D'UNE LIGNE DE TÂCHE
// ============================================
function createTaskRow(task) {
  const row = document.createElement("tr")
  row.id = `task-${task.id}`

  const startDate = task.startDate ? new Date(task.startDate).toLocaleDateString("fr-FR") : ""
  const endDate = task.endDate ? new Date(task.endDate).toLocaleDateString("fr-FR") : ""

  const statusClass = getStatusClass(task.status)

  row.innerHTML = `
    <td><strong>${task.title}</strong></td>
    <td>${task.description}</td>
    <td>${startDate}</td>
    <td>${endDate}</td>
    <td><span class="task-status-badge ${statusClass}">${task.status}</span></td>
    <td>
      <div class="task-actions-cell">
        <button class="task-action-btn edit" onclick="openEditTaskModal('${task.id}')">✏️ Modifier</button>
        <button class="task-action-btn delete" onclick="confirmDeleteTask('${task.id}')">🗑️ Supprimer</button>
      </div>
    </td>
  `

  return row
}

// ============================================
// FONCTIONS POUR LES STATUTS
// ============================================
function getStatusClass(status) {
  switch (status) {
    case "En cours":
      return "status-en-cours"
    case "Terminé":
      return "status-termine"
    case "En attente":
      return "status-en-attente"
    default:
      return "status-en-cours"
  }
}

// ============================================
// MODIFICATION DE TÂCHE
// ============================================
async function openEditTaskModal(taskId) {
  try {
    const taskDoc = await db.collection("tasks").doc(taskId).get()
    if (!taskDoc.exists) {
      alert("Tâche non trouvée")
      return
    }

    const task = taskDoc.data()

    document.getElementById("editTaskId").value = taskId
    document.getElementById("editTaskTitle").value = task.title
    document.getElementById("editTaskDescription").value = task.description

    const startDate = task.startDate ? new Date(task.startDate.toDate()).toISOString().split("T")[0] : ""
    const endDate = task.endDate ? new Date(task.endDate.toDate()).toISOString().split("T")[0] : ""

    document.getElementById("editTaskStartDate").value = startDate
    document.getElementById("editTaskEndDate").value = endDate
    document.getElementById("editTaskStatus").value = task.status
    document.getElementById("editTaskNotes").value = task.notes || ""

    document.getElementById("editTaskModal").classList.add("active")
  } catch (error) {
    console.error("[v0] Erreur lors du chargement de la tâche:", error)
    alert("Erreur lors du chargement de la tâche")
  }
}

function closeEditTaskModal() {
  document.getElementById("editTaskModal").classList.remove("active")
  document.getElementById("editTaskForm").reset()
}

document.addEventListener("DOMContentLoaded", () => {
  const editTaskForm = document.getElementById("editTaskForm")
  if (editTaskForm) {
    editTaskForm.addEventListener("submit", async (e) => {
      e.preventDefault()
      const taskId = document.getElementById("editTaskId").value
      const title = document.getElementById("editTaskTitle").value
      const description = document.getElementById("editTaskDescription").value
      const startDate = document.getElementById("editTaskStartDate").value
      const endDate = document.getElementById("editTaskEndDate").value
      const status = document.getElementById("editTaskStatus").value
      const notes = document.getElementById("editTaskNotes").value

      try {
        await db
          .collection("tasks")
          .doc(taskId)
          .update({
            title: title,
            description: description,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
            status: status,
            notes: notes,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedBy: currentUser.uid,
            updatedByName: document.getElementById("userName")?.textContent || "Utilisateur",
          })

        closeEditTaskModal()
        alert("Tâche modifiée avec succès !")
        loadTasks()
      } catch (error) {
        alert("Erreur: " + error.message)
      }
    })
  }

  window.addEventListener("click", (e) => {
    const editTaskModal = document.getElementById("editTaskModal")

    if (e.target === editTaskModal) {
      closeEditTaskModal()
    }
  })

  const editTaskCloseModal = document.querySelector("#editTaskModal .edit-task-close")
  if (editTaskCloseModal) {
    editTaskCloseModal.addEventListener("click", () => {
      closeEditTaskModal()
    })
  }
})

// ============================================
// SUPPRESSION DE TÂCHE
// ============================================
function confirmDeleteTask(taskId) {
  if (confirm("Êtes-vous sûr de vouloir supprimer cette tâche ?")) {
    deleteTask(taskId)
  }
}

async function deleteTask(taskId) {
  try {
    const taskDoc = await db.collection("tasks").doc(taskId).get()
    if (!taskDoc.exists) {
      alert("Tâche non trouvée")
      return
    }

    await db.collection("tasks").doc(taskId).delete()

    const streamRef = db.collection("streams").doc(currentStreamId)
    const streamDoc = await streamRef.get()
    const currentCount = streamDoc.data().tasksCount || 0
    if (currentCount > 0) {
      await streamRef.update({
        tasksCount: currentCount - 1,
      })
    }

    loadTasks()
    alert("Tâche supprimée avec succès !")
  } catch (error) {
    console.error("[v0] Erreur lors de la suppression de la tâche:", error)
    alert("Erreur lors de la suppression de la tâche")
  }
}
