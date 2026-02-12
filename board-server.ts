import express from "express";
// {Application,Request,Response}
import cors from "cors";
import oracledb,{Connection} from "oracledb";
import request from "request";

const app=express();
// CrossOrigin(origins="*")
app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
}))
app.use(express.json());

app.listen(3355,()=>{
    console.log("Server is running : http://localhost:3355");
});

oracledb.outFormat=oracledb.OUT_FORMAT_OBJECT

async function getConnection(){
    return await oracledb.getConnection({
        user:'hr',
        password:'happy',
        connectionString:"211.238.142.22:1521/xe"
    })
}

app.get("/board/list_node", async (req, res)=>{
    let conn;
    //  /board/list_node?page=1
    const page=parseInt(req.query.page as string)||1
    const rowSize=10;
    const start=(page-1)*rowSize;

    try {
        conn=await getConnection();
        const listSql=`
            SELECT no,subject,name,TO_CHAR(regdate,'YYYY-MM-DD') as dbday,hit
            FROM board_1
            ORDER BY no DESC
            OFFSET ${start} ROWS FETCH NEXT 10 ROWS ONLY
        `
        const totalSql=`
            SELECT CEIL(COUNT(*)/10.0) AS totalpage
            FROM board_1
        `
        const result=await conn.execute(listSql);
        const total=await conn.execute(totalSql);
        const totalpage=(total.rows as {TOTALPAGE:number}[])[0].TOTALPAGE
        console.log(result.rows)

        res.json({
            curpage: page,
            totalpage,
            list: result.rows
        })
    }catch(err) {
        console.log(err);
    }
    finally {
        if(conn){
            await conn.close()
        }
    }
})

app.post("/board/insert_node", async (req, res)=>{
    let conn
    const {name,subject,content,pwd}=req.body;

    try {
        conn = await getConnection();
        const sql=`
            INSERT INTO board_1 (no,name,subject,content,pwd)
            VALUES(BR1_NO_SEQ.nextval, :name, :subject, :content, :pwd)
        `
        await conn.execute(
            sql,
            {name,subject,content,pwd},
            {autoCommit:true}
        )
        res.json({msg:'yes'})
    } catch (err) {
        console.error(err);
        res.status(500).json({msg:'no'});
    } finally {
        if(conn){
            await conn.close()
        }
    }
})
// 상세보기
app.get("/board/detail_node", async (req, res)=>{
    let conn
    const no=req.query.no||1
    try {
        conn=await getConnection();
        const sql1=`UPDATE board_1 SET hit=hit+1 WHERE no=${no}`
        await conn.execute(
            sql1,
            {},
            {autoCommit:true}
            )

        const sql2=`
            SELECT no,subject,TO_CHAR(content) AS content,name,hit,
                TO_CHAR(regdate, 'YYYY-MM-DD') as dbday
            FROM board_1
            WHERE no=${no}
        `
        const result=await conn.execute(sql2)
        res.json(result.rows?.[0])

    } catch (err) {
        console.error(err);
    } finally {
        if(conn){
            await conn.close()
        }
    }
})

app.get("/board/update_node", async (req, res)=>{
    let conn
    const no=Number(req.query.no)

    try {
        conn=await getConnection();
        const sql=`
            SELECT no,name,subject,TO_CHAR(content) AS content FROM board_1
            WHERE no=${no}
        `
        const result=await conn.execute(sql)
        console.log(result)
        res.json(result.rows?.[0])
    } catch (err) {
        console.error(err);
    } finally {
        if(conn){
            await conn.close()
        }
    }
})

// 수정
app.put("/board/update_ok_node", async (req, res)=>{
    let conn
    const {no,name,subject,content,pwd}=req.body;

    try {
        conn=await getConnection();

        const checkSql=`SELECT COUNT(*) as res FROM board_1
                    WHERE no=${no} AND pwd=${pwd}
        `
        const check= await conn.execute(checkSql)
        const count = (check.rows as any[])[0].RES

        if(count===0) {
            // console.log("비밀번호가 틀립니다")
            res.json({msg:'no'})
            return
        }
        const updateSql=`UPDATE board_1 SET 
                        name='${name}',
                        subject='${subject}',
                        content='${content}'
                        WHERE no=${no}      
                   `
        await conn.execute(
            updateSql,
            {},
            {autoCommit:true}
            )
        res.json({msg:'yes'})
    } catch (error) {
        console.error(error);
    } finally {
        if(conn){
            await conn.close()
        }
    }
})

app.delete("/board/delete_node/:no/:pwd", async (req, res)=>{
    const no=req.params.no
    const pwd=req.params.pwd

    let conn

    try {
        conn = await getConnection();

        const checkSql=`SELECT COUNT(*) as res FROM board_1
                    WHERE no=${no} AND pwd=${pwd}
        `
        const check= await conn.execute(checkSql)
        const count = (check.rows as any[])[0].RES

        if(count===0) {

            res.json({msg:'no'})
            return
        }

        const deleteSql=`DELETE FROM board_1
                    WHERE no=${no}
        `
        await conn.execute(deleteSql,{},{autoCommit:true})

        res.json({msg:'yes'})

    } catch (err) {
        console.error(err);
    } finally {
        if(conn){
            await conn.close()
        }
    }
})

// 뉴스 검색
const client_id = 'q6hmO_lV5f8f0DCNuH3A';
const client_secret = 'WRQvGG92Ii';
app.get('/news/find_node', function (req, res) {
    const query=req.query.query as string

    if(!query)
        return res.status(404).send({message:'검색어가 없습니다'})
    const api_url = 'https://openapi.naver.com/v1/search/news?display=50&query=' + encodeURI(query); // JSON 결과
//   var api_url = 'https://openapi.naver.com/v1/search/blog.xml?query=' + encodeURI(req.query.query); // XML 결과

    const options = {
        url: api_url,
        headers: {'X-Naver-Client-Id':client_id, 'X-Naver-Client-Secret': client_secret}
    };
    request.get(options, function (error:any, response:any, body:any) {
        if (!error && response.statusCode == 200) {
            res.writeHead(200, {'Content-Type': 'text/json;charset=utf-8'});
            console.log(body);
            res.end(body);
        } else {
            res.status(response.statusCode).end();
            console.log('error = ' + response.statusCode);
        }
    });
});
