import { useState } from 'react'

function App() {
  const [members, setMembers] = useState(0)

  return (
    <main>
      <h1>Emerald Gym</h1>
      <p>Membership Management System</p>

      <h2>Total Members: {members}</h2>

      <button onClick={() => setMembers(members + 1)}>
        Add Member
      </button>
    </main>
  )
}

export default App