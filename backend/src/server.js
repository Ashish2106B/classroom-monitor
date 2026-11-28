require('dotenv').config()

const app = require('./app')
const port = Number(process.env.PORT) || 5050

app.listen(port, () => {
  console.log(`Classroom Monitoring System API listening on port ${port}`)
})
