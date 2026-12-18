const router=require('express').Router();
const Item=require('../models/Item');
const User=require('../models/User');
const {protect}=require('../middleware/auth');
const {safe,validId,escapeRegex,asyncRoute,serialize,imageType,itemFields,matchScore,categories}=require('../utils');
const person=(q)=>q.populate('reportedBy','name email phone').populate('claimedBy','name email phone');
const missing=res=>res.status(404).json({message:'Item not found.'});
const own=(item,user)=>String(item.reportedBy?._id||item.reportedBy)===String(user._id);
const participate=(item,user)=>own(item,user)||String(item.claimedBy?._id||item.claimedBy)===String(user._id);
const permitted=(item,user)=>own(item,user)||user.role==='admin';
router.get('/stats',asyncRoute(async(req,res)=>{
 const [lost,found,resolved]=await Promise.all([Item.countDocuments({type:'lost',status:'open'}),Item.countDocuments({type:'found',status:'open'}),Item.countDocuments({status:'resolved'})]);res.json({lost,found,resolved});
}));
router.get('/',asyncRoute(async(req,res)=>{
 const q={status:'open'};const type=safe(req.query.type),category=safe(req.query.category),search=safe(req.query.search,100);
 if(['lost','found'].includes(type))q.type=type;
 if(categories.includes(category))q.category=category;
 if(search){const r=new RegExp(escapeRegex(search),'i');q.$or=[{title:r},{description:r},{location:r}];}
 const page=Math.max(1,Math.min(1000,parseInt(req.query.page)||1));
 const limit=12; const [items,total]=await Promise.all([Item.find(q).populate('reportedBy','name').sort({createdAt:req.query.sort==='oldest'?1:-1}).skip((page-1)*limit).limit(limit),Item.countDocuments(q)]);
 res.json({items:items.map(x=>serialize(x)),total,page,limit});
}));
router.get('/my',protect,asyncRoute(async(req,res)=>res.json((await person(Item.find({$or:[{reportedBy:req.user._id},{claimedBy:req.user._id}]})).sort({createdAt:-1})).map(x=>serialize(x,req.user)))));
router.get('/saved',protect,asyncRoute(async(req,res)=>res.json((await person(Item.find({_id:{$in:req.user.savedItems||[]}})).sort({createdAt:-1})).map(x=>serialize(x,req.user)))));
router.post('/',protect,asyncRoute(async(req,res)=>{
 let data;try{data=itemFields(req.body);}catch(e){return res.status(400).json({message:e.message});}
 const item=await Item.create({...data,reportedBy:req.user._id});res.status(201).json(serialize(item,req.user));
}));
router.param('id',(req,res,next,id)=>validId(id)?next():res.status(400).json({message:'Invalid item ID.'}));
router.get('/:id/image',asyncRoute(async(req,res)=>{
 const item=await Item.findById(req.params.id).select('image');
 if(!item||!item.image)return missing(res);const img=imageType(item.image);
 if(!img)return missing(res);
 res.set({'Content-Type':img.mime,'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}).send(img.buffer);
}));
router.get('/:id/matches',protect,asyncRoute(async(req,res)=>{
 const item=await Item.findById(req.params.id);if(!item)return missing(res);
 if(!participate(item,req.user)&&req.user.role!=='admin')return res.status(403).json({message:'Only participants can view matches.'});
 const candidates=await Item.find({type:item.type==='lost'?'found':'lost',status:'open',reportedBy:{$ne:req.user._id}}).populate('reportedBy','name').sort({createdAt:-1}).limit(100);
 const matches=candidates.map(x=>({item:serialize(x),score:matchScore(item,x)})).filter(x=>x.score>=55).sort((a,b)=>b.score-a.score).slice(0,5);
 res.json(matches);
}));
router.get('/:id',protect,asyncRoute(async(req,res)=>{
 const item=await person(Item.findById(req.params.id));if(!item)return missing(res);
 if(item.status!=='open'&&!participate(item,req.user)&&req.user.role!=='admin')return missing(res);
 res.json(serialize(item,req.user));
}));
router.put('/:id',protect,asyncRoute(async(req,res)=>{
 const item=await Item.findById(req.params.id);if(!item)return missing(res);if(!permitted(item,req.user))return res.status(403).json({message:'Not authorized.'});
 if(item.status==='resolved')return res.status(409).json({message:'Resolved reports cannot be edited.'});
 let data;try{data=itemFields(req.body,true);}catch(e){return res.status(400).json({message:e.message});}
 if(item.status==='claimed')delete data.type;
 Object.assign(item,data,{updatedAt:new Date()});await item.save();res.json(serialize(item,req.user));
}));
router.post('/:id/save',protect,asyncRoute(async(req,res)=>{
 const item=await Item.findById(req.params.id).select('_id');if(!item)return missing(res);
 const exists=(req.user.savedItems||[]).some(x=>String(x)===req.params.id);
 const user=await User.findByIdAndUpdate(req.user._id,exists?{$pull:{savedItems:item._id}}:{$addToSet:{savedItems:item._id}},{new:true});
 res.json({saved:!exists,savedItems:user.savedItems});
}));
router.post('/:id/claim',protect,asyncRoute(async(req,res)=>{
 const item=await Item.findById(req.params.id);if(!item)return missing(res);if(own(item,req.user))return res.status(400).json({message:'You cannot claim your own report.'});
 const changed=await Item.findOneAndUpdate({_id:item._id,status:'open'},{$set:{status:'claimed',claimedBy:req.user._id,reporterConfirmed:false,claimerConfirmed:false,updatedAt:new Date()}},{new:true});
 if(!changed)return res.status(409).json({message:'This item is no longer open.'});res.json(serialize(changed,req.user));
}));
router.post('/:id/confirm',protect,asyncRoute(async(req,res)=>{
 const item=await Item.findById(req.params.id);if(!item)return missing(res);if(!participate(item,req.user))return res.status(403).json({message:'Not authorized.'});
 if(item.status!=='claimed')return res.status(409).json({message:'Item is not awaiting confirmation.'});
 const key=own(item,req.user)?'reporterConfirmed':'claimerConfirmed';
 const updated=await Item.findOneAndUpdate({_id:item._id,status:'claimed'},{$set:{[key]:true,updatedAt:new Date()}},{new:true});
 if(!updated)return res.status(409).json({message:'Item status changed; refresh and try again.'});
 const done=await Item.findOneAndUpdate({_id:item._id,status:'claimed',reporterConfirmed:true,claimerConfirmed:true},{$set:{status:'resolved',updatedAt:new Date()}},{new:true});
 res.json({resolved:!!done,item:serialize(done||updated,req.user)});
}));
router.post('/:id/cancel-claim',protect,asyncRoute(async(req,res)=>{
 const item=await Item.findById(req.params.id);if(!item)return missing(res);if(!participate(item,req.user)&&req.user.role!=='admin')return res.status(403).json({message:'Not authorized.'});
 const updated=await Item.findOneAndUpdate({_id:item._id,status:'claimed'},{$set:{status:'open',claimedBy:null,reporterConfirmed:false,claimerConfirmed:false,updatedAt:new Date()}},{new:true});
 if(!updated)return res.status(409).json({message:'No active claim.'});res.json(serialize(updated,req.user));
}));
router.delete('/:id',protect,asyncRoute(async(req,res)=>{
 const item=await Item.findById(req.params.id);if(!item)return missing(res);if(!permitted(item,req.user))return res.status(403).json({message:'Not authorized.'});
 await item.deleteOne();await User.updateMany({savedItems:item._id},{$pull:{savedItems:item._id}});res.json({message:'Report deleted.'});
}));
module.exports=router;
