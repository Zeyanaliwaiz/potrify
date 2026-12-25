
require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA = path.join(ROOT,"data");
const UPLOADS = path.join(ROOT,"public","uploads");
fs.mkdirSync(DATA,{recursive:true}); fs.mkdirSync(UPLOADS,{recursive:true});
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS || 0));
app.use(helmet({crossOriginResourcePolicy:{policy:"cross-origin"},contentSecurityPolicy:{directives:{"img-src":["'self'","data:","https://images.unsplash.com","https://placehold.co"],"script-src":["'self'"],"style-src":["'self'","'unsafe-inline'","https://fonts.googleapis.com"],"font-src":["'self'","https://fonts.gstatic.com"],"connect-src":["'self'"]}}}));
app.use(express.json({limit:"100kb"}));
app.use(express.urlencoded({extended:false,limit:"100kb"}));
app.use(express.static(path.join(ROOT,"public")));
const db = new Database(path.join(DATA,"potrify.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,title TEXT NOT NULL,price INTEGER NOT NULL,category TEXT NOT NULL,format TEXT NOT NULL,image TEXT NOT NULL,description TEXT DEFAULT '',active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,order_number TEXT UNIQUE,customer TEXT,phone TEXT,address TEXT,city TEXT,province TEXT,postal_code TEXT,country TEXT,payment TEXT,total INTEGER,items TEXT,status TEXT DEFAULT 'new',ip_country TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS custom_requests(id TEXT PRIMARY KEY,request_number TEXT UNIQUE,name TEXT,phone TEXT,email TEXT,style TEXT,format TEXT,details TEXT,photo_url TEXT,status TEXT DEFAULT 'new',ip_country TEXT,created_at TEXT);
`);
const seed=[
["p1","The Quiet Muse",4500,"Portraits","Framed / unframed","https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=800&q=85","A timeless portrait for a thoughtful space."],
["p2","Golden Hour",5200,"Modern","Framed","https://images.unsplash.com/photo-1577083552431-6e5fd01aa342?auto=format&fit=crop&w=800&q=85","Warm tones and a little everyday radiance."],
["p3","Blue Reverie",2800,"Abstract","Unframed print","https://images.unsplash.com/photo-1541961017774-22349e4a1262?auto=format&fit=crop&w=800&q=85","A calm statement piece in expressive blue."],
["p4","Old Soul",3900,"Vintage","Framed / unframed","https://images.unsplash.com/photo-1578301978693-85fa9c0320b9?auto=format&fit=crop&w=800&q=85","Classic character with a collected feel."],
["p5","Color Study",2400,"Abstract","Unframed print","https://images.unsplash.com/photo-1549490349-8643362247b5?auto=format&fit=crop&w=800&q=85","A lively composition for a blank wall."],
["p6","The Collector",5900,"Portraits","Framed","https://images.unsplash.com/photo-1577083552431-6e5fd01aa342?auto=format&fit=crop&w=800&q=85","An expressive portrait with gallery energy."]
];
if(db.prepare("SELECT count(*) n FROM products").get().n===0){const ins=db.prepare("INSERT INTO products(id,title,price,category,format,image,description) VALUES(?,?,?,?,?,?,?)");for(const p of seed)ins.run(...p)}
const sessions = new Map();
const limiter=rateLimit({windowMs:15*60*1000,limit:60,standardHeaders:"draft-7",legacyHeaders:false});
app.use("/api",limiter);
const id=()=>crypto.randomUUID();
const orderNo=prefix=>prefix+"-"+new Date().toISOString().slice(2,10).replaceAll("-","")+"-"+crypto.randomBytes(2).toString("hex").toUpperCase();
function clean(v,max=500){return String(v??"").trim().slice(0,max)}
function validPKPhone(v){return /^(\+92|0092|0)3\d{9}$/.test(String(v||"").replace(/[\s-]/g,""))}
function privateIp(ip){return !ip||ip==="::1"||ip==="127.0.0.1"||ip.startsWith("10.")||ip.startsWith("192.168.")||ip.startsWith("172.")}
async function detectCountry(req){
 const ip=(req.ip||"").replace("::ffff:","");
 if(privateIp(ip))return process.env.NODE_ENV==="production" ? null : "PK";
 if(process.env.TRUST_CLOUDFLARE_COUNTRY==="true" && /^[A-Z]{2}$/.test(req.get("CF-IPCountry")||""))return req.get("CF-IPCountry");
 try{const r=await fetch("https://ipapi.co/"+encodeURIComponent(ip)+"/country/",{signal:AbortSignal.timeout(3500)});if(!r.ok)return null;const c=(await r.text()).trim().toUpperCase();return /^[A-Z]{2}$/.test(c)?c:null}catch{return null}
}
async function requirePakistan(req,res,next){
 const country=await detectCountry(req);
 if(country!=="PK")return res.status(403).json({error:country?"POTRIFY accepts orders from Pakistan only.":"We could not verify your location. Please try again from a Pakistan-based connection."});
 req.ipCountry=country;next();
}
function requireAdmin(req,res,next){const token=(req.get("authorization")||"").replace(/^Bearer\s+/i,"");const session=sessions.get(token);if(!session||session.expires<Date.now()){return res.status(401).json({error:"Please sign in to the studio again."})}next()}
const upload=multer({storage:multer.diskStorage({destination:(req,file,cb)=>cb(null,UPLOADS),filename:(req,file,cb)=>cb(null,crypto.randomUUID()+path.extname(file.originalname).toLowerCase())}),limits:{fileSize:10*1024*1024,files:1},fileFilter:(req,file,cb)=>{const ok=["image/jpeg","image/png","image/webp"].includes(file.mimetype);cb(ok?null:new Error("Upload a JPG, PNG or WEBP image."),ok)}});
app.get("/api/products",(req,res)=>res.json({products:db.prepare("SELECT id,title,price,category,format,image,description FROM products WHERE active=1 ORDER BY rowid DESC").all()}));
app.post("/api/orders",requirePakistan,(req,res)=>{
 const d=req.body||{};
 if(d.country!=="PK")return res.status(403).json({error:"Delivery is available in Pakistan only."});
 if(!clean(d.customer,100)||!validPKPhone(d.phone)||clean(d.address,500).length<8||!clean(d.city,80)||!clean(d.province,100))return res.status(400).json({error:"Please complete your name, valid Pakistani mobile number and full Pakistan delivery address."});
 const allowed=["Cash on Delivery","Easypaisa","JazzCash","Bank transfer"];if(!allowed.includes(d.payment))return res.status(400).json({error:"Select one of the available local payment methods."});
 if(!Array.isArray(d.items)||!d.items.length||d.items.length>30)return res.status(400).json({error:"Your bag is empty or contains too many different items."});
 let items=[],total=0;
 for(const line of d.items){const p=db.prepare("SELECT id,title,price FROM products WHERE id=? AND active=1").get(String(line.productId));const qty=Math.max(1,Math.min(10,Number(line.qty)||1));if(!p)return res.status(400).json({error:"An item in your bag is no longer available. Refresh the collection."});items.push({productId:p.id,title:p.title,price:p.price,qty});total+=p.price*qty}
 const number=orderNo("PTR"),now=new Date().toISOString();
 db.prepare("INSERT INTO orders(id,order_number,customer,phone,address,city,province,postal_code,country,payment,total,items,ip_country,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id(),number,clean(d.customer,100),clean(d.phone,25),clean(d.address,500),clean(d.city,80),clean(d.province,100),clean(d.postalCode,10),"PK",d.payment,total,JSON.stringify(items),"PK",now);
 const paymentInstructions=d.payment==="Cash on Delivery"?"Pay cash to the courier when your parcel arrives.":(process.env[d.payment==="Easypaisa"?"EASYPAISA_ACCOUNT":d.payment==="JazzCash"?"JAZZCASH_ACCOUNT":"BANK_TRANSFER_DETAILS"]||"Our team will contact you with verified payment instructions before you transfer. Do not send money to an unverified number.");
 res.status(201).json({orderNumber:number,message:"Your order is received and awaiting confirmation. Our team will contact you before dispatch.",paymentInstructions});
});
app.post("/api/custom-requests",requirePakistan,upload.single("photo"),(req,res)=>{
 const d=req.body||{};if(d.country!=="PK")return res.status(403).json({error:"Custom commissions are currently available in Pakistan only."});
 if(!clean(d.name,100)||!validPKPhone(d.phone)||!clean(d.style,100)||!clean(d.format,100)||!req.file)return res.status(400).json({error:"Please complete the form and attach a valid photo."});
 const number=orderNo("POR"),photoUrl="/uploads/"+req.file.filename;
 db.prepare("INSERT INTO custom_requests(id,request_number,name,phone,email,style,format,details,photo_url,ip_country,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(id(),number,clean(d.name,100),clean(d.phone,25),clean(d.email,160),clean(d.style,100),clean(d.format,100),clean(d.details,1000),photoUrl,"PK",new Date().toISOString());
 res.status(201).json({requestNumber:number});
});
app.post("/api/admin/login",(req,res)=>{
 const pass=String(req.body?.password||"");if(!process.env.ADMIN_PASSWORD)return res.status(503).json({error:"Studio login is not configured. Set ADMIN_PASSWORD in your environment."});
 const a=Buffer.from(pass),b=Buffer.from(process.env.ADMIN_PASSWORD);if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return res.status(401).json({error:"Incorrect studio password."});
 const token=crypto.randomBytes(32).toString("hex");sessions.set(token,{expires:Date.now()+8*60*60*1000});res.json({token});
});
app.get("/api/admin/dashboard",requireAdmin,(req,res)=>{
 const products=db.prepare("SELECT * FROM products ORDER BY rowid DESC").all();
 const orders=db.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 300").all().map(o=>({...o,items:JSON.parse(o.items)}));
 const customRequests=db.prepare("SELECT * FROM custom_requests ORDER BY created_at DESC LIMIT 200").all();
 res.json({products,orders,customRequests});
});
app.post("/api/admin/products",requireAdmin,upload.single("imageFile"),(req,res)=>{
 const d=req.body||{};const title=clean(d.title,100),price=Math.round(Number(d.price));
 const image=req.file?"/uploads/"+req.file.filename:clean(d.image,1000);
 if(!title||!Number.isFinite(price)||price<1||price>10000000||!clean(d.category,50)||!clean(d.format,80)||!(/^(https?:\/\/|\/uploads\/)/i.test(image)))return res.status(400).json({error:"Enter a title, valid PKR price, category, format and upload an image or provide a valid image URL."});
 const productId=id();db.prepare("INSERT INTO products(id,title,price,category,format,image,description) VALUES(?,?,?,?,?,?,?)").run(productId,title,price,clean(d.category,50),clean(d.format,80),image,clean(d.description,500));res.status(201).json({id:productId,image});
});
app.delete("/api/admin/products/:id",requireAdmin,(req,res)=>{db.prepare("UPDATE products SET active=0 WHERE id=?").run(req.params.id);res.json({ok:true})});
app.patch("/api/admin/orders/:id",requireAdmin,(req,res)=>{const s=String(req.body?.status||"");if(!["confirmed","processing","shipped","delivered","cancelled"].includes(s))return res.status(400).json({error:"Invalid order status."});db.prepare("UPDATE orders SET status=? WHERE id=?").run(s,req.params.id);res.json({ok:true})});
app.get("/api/admin/orders.csv",requireAdmin,(req,res)=>{
 const rows=db.prepare("SELECT order_number,customer,phone,address,city,province,payment,total,status,items,created_at FROM orders ORDER BY created_at DESC").all();
 const q=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
 const csv=[["Order","Customer","Phone","Address","City","Province","Payment","Total PKR","Status","Items","Created"],...rows.map(o=>[o.order_number,o.customer,o.phone,o.address,o.city,o.province,o.payment,o.total,o.status,JSON.parse(o.items).map(x=>`${x.title} x${x.qty}`).join("; "),o.created_at])].map(r=>r.map(q).join(",")).join("\n");
 res.json({csv});
});
app.use((err,req,res,next)=>{if(err instanceof multer.MulterError)return res.status(400).json({error:err.code==="LIMIT_FILE_SIZE"?"Photo must be 10 MB or smaller.":"Photo upload failed."});if(err)return res.status(400).json({error:err.message||"Request failed."});next()});
app.get(/.*/,(req,res)=>res.sendFile(path.join(ROOT,"public","index.html")));
app.listen(PORT,()=>console.log(`POTRIFY running at http://localhost:${PORT}`));
