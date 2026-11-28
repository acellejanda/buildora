import { kinds, list, save, archive, restore, purge, lookups, recentWorkers, summary, exportCsv, allowedKinds, canCreate, canManage, errorResponse } from '../../services/buildoraApi.js';

const trap = fn => async (req,res) => { try { await fn(req,res); } catch(e) { errorResponse(e,res); } };
const validId = id => /^[1-9]\d*$/.test(String(id)) && Number.isSafeInteger(Number(id));

export function makeController(kind) {
  return {
    list: trap(async (req,res) => res.json(await list(req,kind,{page:req.query.page,pageSize:req.query.pageSize,archived:false}))),
    create: trap(async (req,res) => res.status(201).json(await save(req,kind,req.body))),
    update: trap(async (req,res) => {
      if (!validId(req.params.id)) return res.status(400).json({message:'Invalid record ID.'});
      res.json(await save(req,kind,req.body,Number(req.params.id)));
    }),
    archive: trap(async(req,res)=>{
      if (!validId(req.params.id)) return res.status(400).json({message:'Invalid record ID.'});
      await archive(req,kind,Number(req.params.id)); res.json({message:'Record archived.'});
    }),
    archived: trap(async(req,res)=>{
      if (!canManage(req)) return res.status(403).json({message:'Not allowed.'});
      res.json(await list(req,kind,{...req.query,archived:true}));
    }),
    restore: trap(async(req,res)=>{
      if (!validId(req.params.id)) return res.status(400).json({message:'Invalid record ID.'});
      await restore(req,kind,Number(req.params.id)); res.json({message:'Record restored.'});
    }),
    purge: trap(async(req,res)=>{
      if (!validId(req.params.id)) return res.status(400).json({message:'Invalid record ID.'});
      await purge(req,kind,Number(req.params.id)); res.json({message:'Permanently deleted.'});
    }),
    export: trap(async (req,res) => {
      const result = await exportCsv(req,kind);
      res.setHeader('Content-Type','text/csv; charset=utf-8');
      res.setHeader('Content-Disposition',`attachment; filename="buildora-${kind}.csv"`);
      if (result.capped) res.setHeader('X-Export-Capped','true');
      res.send(result.csv);
    })
  };
}

export const bootstrap = trap(async(req,res)=>{
  res.json({
    user: {id:req.identity.id,name:req.identity.name,email:req.identity.email,roles:req.identity.roles},
    roles:req.identity.roles,
    canManage:canManage(req),
    kinds: Object.fromEntries(allowedKinds(req).map(key=>[key,{
      title:kinds[key].title, fields:kinds[key].fields, canCreate:canCreate(req,key)
    }])),
    lookups: await lookups(req),
    summary: await summary(req)
  });
});
export const workerNotifications = trap(async (req, res) => {
  if (!canManage(req)) return res.status(403).json({ message: 'Not allowed.' });
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ rows: await recentWorkers() });
});

export const stats = trap(async(req,res)=>res.json(await summary(req)));
