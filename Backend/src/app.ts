import express from "express" ;
import cors from "cors" ;
import helmet from "helmet";
import { success } from "zod";
import { timeStamp } from "node:console";

const app = express()

app.use(helmet())

app.use(cors())

app.use(express.json())

app.use(express.urlencoded({extended : true}))

app.get("/health" , (req , res) => {
    res.status(200).json({
        success : true ,
        message : "API is Running great",
        timeStamp : new Date().toISOString()
    })
})
export default app;

