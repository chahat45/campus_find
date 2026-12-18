const {test}=require('node:test'),assert=require('node:assert/strict');
const request=require('supertest'),mongoose=require('mongoose');
test('full two-user report → saved → match → claim → confirm → resolve workflow',{skip:!process.env.TEST_MONGO_URI},async()=>{
 process.env.MONGO_URI=process.env.TEST_MONGO_URI;
 process.env.JWT_SECRET='test-only-random-secret-1234567890-abcdef';
 const app=require('../backend/app'),User=require('../backend/models/User'),Item=require('../backend/models/Item');
 const run=Date.now().toString(36),emailA='reporter-'+run+'@example.com',emailB='finder-'+run+'@example.com';let a,b;
 try{
   a=(await request(app).post('/api/auth/register').send({name:'Test Reporter',email:emailA,password:'LongDemoPassword123',phone:'Private A'}).expect(201)).body;
   b=(await request(app).post('/api/auth/register').send({name:'Test Finder',email:emailB,password:'LongDemoPassword123',phone:'Private B'}).expect(201)).body;
   const auth=(r,user)=>r.set('Authorization','Bearer '+user.token);
   await request(app).post('/api/auth/login').send({email:emailA,password:'wrong'}).expect(401);
   await request(app).post('/api/auth/login').send({email:emailA,password:'LongDemoPassword123'}).expect(200);
   const fields={title:'Black wallet '+run,category:'Wallet',description:'Leather black wallet',location:'Central Library',date:'2025-12-01',type:'lost',internalMessage:'Private collection note'};
   const report=(await auth(request(app).post('/api/items'),a).send(fields).expect(201)).body;
   const found=(await auth(request(app).post('/api/items'),b).send({...fields,type:'found'}).expect(201)).body;
   const publicPage=(await request(app).get('/api/items').query({search:run}).expect(200)).body;
   assert.equal(publicPage.total,2);assert.equal(publicPage.items[0].internalMessage,undefined);assert.equal(publicPage.items[0].reportedBy.email,undefined);
   const matches=(await auth(request(app).get('/api/items/'+report._id+'/matches'),a).expect(200)).body;assert.equal(matches[0].item._id,found._id);
   assert.equal((await auth(request(app).post('/api/items/'+report._id+'/save'),b).expect(200)).body.saved,true);
   assert.equal((await auth(request(app).get('/api/items/saved'),b).expect(200)).body.some(i=>i._id===report._id),true);
   await auth(request(app).put('/api/items/'+report._id),b).send({title:'Unauthorized'}).expect(403);
   await auth(request(app).post('/api/items/'+report._id+'/claim'),a).expect(400);
   await auth(request(app).post('/api/items/'+report._id+'/claim'),b).expect(200);
   const detail=(await auth(request(app).get('/api/items/'+report._id),b).expect(200)).body;assert.equal(detail.reportedBy.email,emailA);
   assert.equal((await auth(request(app).post('/api/items/'+report._id+'/confirm'),a).expect(200)).body.resolved,false);
   assert.equal((await auth(request(app).post('/api/items/'+report._id+'/confirm'),b).expect(200)).body.resolved,true);
   const mine=(await auth(request(app).get('/api/items/my'),a).expect(200)).body;assert.equal(mine.find(i=>i._id===report._id).status,'resolved');
   await auth(request(app).get('/api/admin/stats'),a).expect(403);
 }finally{
  const ids=(await User.find({email:{$in:[emailA,emailB]}}).select('_id')).map(x=>x._id);
  await Item.deleteMany({reportedBy:{$in:ids}});await User.deleteMany({_id:{$in:ids}});await mongoose.disconnect();
 }
});
