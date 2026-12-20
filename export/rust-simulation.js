// PR61: one deterministic simulation for the windowed game and native fixtures.
// No Macroquad dependency: keep input, time and rendering outside this module.
export const RUST_SIMULATION_SOURCE = String.raw
`use serde_json::{json, Value};

pub fn number(v: Option<&Value>, fallback: f64) -> f64 {
    v.and_then(Value::as_f64).filter(|v| v.is_finite()).unwrap_or(fallback)
}
fn nz(v: Option<&Value>, fallback: f64) -> f64 {
    let n = number(v, fallback); if n == 0.0 { fallback } else { n }
}
fn text(v: Option<&Value>) -> &str { v.and_then(Value::as_str).unwrap_or("") }
fn yes(v: Option<&Value>) -> bool { v.and_then(Value::as_bool).unwrap_or(false) }
fn overlaps(a: [f64; 4], b: [f64; 4]) -> bool {
    a[0] < b[0]+b[2] && a[0]+a[2] > b[0] && a[1] < b[1]+b[3] && a[1]+a[3] > b[1]
}

#[derive(Default, Clone, Copy)]
pub struct Input { pub left: bool, pub right: bool, pub jump: bool }
impl Input {
    pub fn from_json(v: &Value) -> Self {
        Self { left: yes(v.get("left")), right: yes(v.get("right")), jump: yes(v.get("jump")) }
    }
}
pub struct Simulation {
    pub x: f64, pub y: f64, pub vx: f64, pub vy: f64,
    pub w: f64, pub h: f64, pub grounded: bool, pub facing_left: bool,
    pub entities: Vec<Value>, pub collected: Vec<bool>, pub checkpoint: Option<usize>,
    pub spawn: [f64; 2], pub score: f64, pub coins: u64, pub lives: u64,
    pub health: f64, pub max_health: f64, pub inventory: Value, pub flags: Value,
    pub star_time: f64, pub exited: bool, pub next_level: String,
    pub spring_timers: Vec<f64>,
    spawner_accums: Vec<f64>, spawner_seq: u64,
    walk_speed: f64, jump_speed: f64, gravity: f64, max_fall_speed: f64, resistance: f64,
}
impl Simulation {
    pub fn new(map: &Value, level: &Value) -> Self {
        let ts = number(level.get("tileSize"), 32.0).max(1.0);
        let entities = level.get("entities").and_then(Value::as_array).cloned().unwrap_or_default();
        let player = entities.iter().find(|e| text(e.get("type")) == "player" ||
            (text(e.get("type")) == "spawnpoint" && text(e.get("subtype")).starts_with("player")))
            .or_else(|| entities.iter().find(|e| text(e.get("type")) == "spawnpoint"));
        // Authored entity coordinates are tile units, not world pixels.
        let x = number(player.and_then(|e| e.get("x")), 1.0) * ts;
        let y = number(player.and_then(|e| e.get("y")), number(level.get("height"), 4.0)-3.0) * ts;
        let physics = &map["physics"];
        let physics_scale = ts / number(physics.get("referenceTileSize"), 32.0).max(1.0);
        Self {
            x, y, vx: 0.0, vy: 0.0, w: ts*0.8, h: ts*0.9, grounded: false, facing_left: false,
            collected: vec![false; entities.len()], spring_timers: vec![0.0; entities.len()], entities: entities.clone(),
            checkpoint: None, spawn: [x,y], score: 0.0, coins: 0, lives: 3, health: 3.0, max_health: 3.0,
            inventory: json!({}), flags: json!({}), star_time: 0.0, exited: false, next_level: String::new(),
            spawner_accums: vec![0.0; entities.len()], spawner_seq: 0,
            walk_speed: nz(physics.get("walkSpeed"),200.0)*physics_scale,
            jump_speed: nz(physics.get("jumpForce"),-420.0).abs()*physics_scale,
            gravity: nz(physics.get("gravity"),800.0)*nz(physics.get("gravityScale"),1.0)*physics_scale,
            max_fall_speed: nz(physics.get("maxFallSpeed"),800.0)*physics_scale,
            resistance: nz(physics.get("resistance"),0.7),
        }
    }
    pub fn trace(&self) -> Value {
        let mut enemies=json!({});
        let mut spawned=0u64;
        for e in &self.entities {
            if text(e.get("type"))!="enemy" || yes(e.pointer("/alive"))==false && e.get("alive").is_some() { continue; }
            let id=text(e.get("id"));
            let key=if id.starts_with("spawned_") { let k=format!("spawned#{}",spawned);spawned+=1;k } else {id.to_owned()};
            enemies[&key]=json!({"x":number(e.get("x"),0.0),"direction":number(e.get("direction"),1.0)});
        }
        json!({"x":self.x,"y":self.y,"vx":self.vx,"vy":self.vy,"grounded":self.grounded,
            "score":self.score,"coins":self.coins,"lives":self.lives,"health":self.health,
            "inventory":self.inventory,"flags":self.flags,"starTime":self.star_time,
            "collected":self.collected,"checkpoint":self.checkpoint.map(|i| text(self.entities[i].get("id"))),
            "spawnX":self.spawn[0],"spawnY":self.spawn[1],"exit":self.exited,"level":self.next_level,
            "enemies":enemies})
    }
    pub fn step(&mut self, map: &Value, level: &Value, input: Input, dt: f64) {
        let ts = number(level.get("tileSize"),32.0).max(1.0);
        self.spawners(dt,ts);
        self.enemy_walkers(dt,ts,level);
        self.star_time = (self.star_time-dt).max(0.0);
        for t in &mut self.spring_timers { *t = (*t-dt).max(0.0); }
        if input.left { self.vx = -self.walk_speed; self.facing_left = true; }
        else if input.right { self.vx = self.walk_speed; self.facing_left = false; }
        else { self.vx *= self.resistance.powf(dt*60.0); }
        // HTML jumps zero the tangent velocity, even if a direction key is held.
        if input.jump && self.grounded { self.vx = 0.0; self.vy = -self.jump_speed; self.grounded = false; }
        self.vy = (self.vy+self.gravity*dt).min(self.max_fall_speed);
        let steps = ((self.vx.hypot(self.vy)*dt/(ts*0.5)).ceil() as usize).clamp(1,100);
        for _ in 0..steps {
            self.y += self.vy*dt/steps as f64;
            self.vertical(map,level,ts);
            self.x += self.vx*dt/steps as f64;
            self.horizontal(map,level,ts);
        }
        self.x=self.x.clamp(0.0,(number(level.get("width"),1.0)*ts-self.w).max(0.0));
        self.springs(ts);
        self.items(ts);
        self.goals(map,level,ts);
    }
    fn spawners(&mut self, dt:f64, ts:f64) {
        for i in 0..self.entities.len() {
            if text(self.entities[i].get("subtype"))!="enemy_spawner" { continue; }
            if i>=self.spawner_accums.len() { self.spawner_accums.push(0.0); }
            self.spawner_accums[i]+=dt;
            let interval=number(self.entities[i].pointer("/props/interval"),5.0);
            if interval<=0.0 || self.spawner_accums[i]<interval { continue; }
            self.spawner_accums[i]=0.0;
            let enemy_type=text(self.entities[i].pointer("/props/enemyType")).to_owned();
            let max_spawn=number(self.entities[i].pointer("/props/maxSpawn"),5.0).max(0.0) as usize;
            let live=self.entities.iter().filter(|e| text(e.get("type"))=="enemy" && text(e.get("subtype"))==enemy_type && yes(e.pointer("/alive"))).count();
            if live>=max_spawn { continue; }
            self.spawner_seq+=1;
            let x=number(self.entities[i].get("x"),0.0)*ts;
            let y=number(self.entities[i].get("y"),0.0)*ts;
            let e=json!({"id":format!("spawned_{}",self.spawner_seq),"type":"enemy","subtype":enemy_type,
                "x":x,"y":y,"w":ts,"h":ts,"vx":0.0,"vy":0.0,"alive":true,"direction":-1.0,
                "props":{"speed":2,"pattern":"walk"}});
            self.entities.push(e); self.collected.push(false); self.spring_timers.push(0.0);
        }
    }
    fn enemy_walkers(&mut self, dt:f64, ts:f64, level:&Value) {
        let scale=ts/32.0;
        let width=number(level.get("width"),1.0)*ts;
        for e in &mut self.entities {
            if text(e.get("type"))!="enemy" || yes(e.pointer("/alive"))==false { continue; }
            if text(e.get("subtype")).starts_with("spawned_") { continue; }
            let spawned=text(e.get("id")).starts_with("spawned_");
            if !spawned { continue; }
            let direction=number(e.get("direction"),-1.0);
            let speed=number(e.pointer("/props/speed"),2.0)*60.0*scale;
            let mut x=number(e.get("x"),0.0)+direction*speed*dt;
            let w=ts;
            if x<0.0 { x=0.0; } else if x+w>width { x=(width-w).max(0.0); }
            if (direction>0.0 && x+w>=width) || (direction<0.0 && x<=0.0) {
                e["direction"]=json!(-direction);
            }
            e["x"]=json!(x);
        }
    }
    fn rect(&self) -> [f64;4] { [self.x,self.y,self.w,self.h] }
    fn collision_flags(&self, map: &Value, level: &Value, x: i64, y: i64, ts: f64) -> Option<Value> {
        if x<0 || x>=number(level.get("width"),1.0) as i64 || y<0 { return Some(json!({"solid":true})); }
        if let Some(f)=flags_at(map,level,x,y) { return Some(f.clone()); }
        for (i,e) in self.entities.iter().enumerate() {
            if text(e.get("type"))!="obstacle" || text(e.get("subtype"))!="spring" { continue; }
            let [ex,ey,_,_]=entity_rect(e,ts);
            if x!=(ex/ts).floor() as i64 || y!=(ey/ts).floor() as i64 { continue; }
            let [sx,sy,w,h]=spring_rect(e,ts,self.spring_timers[i]>0.0);
            return Some(json!({"solid":true,"surfaceY":sy,"ceilingY":sy+h,"leftX":sx,"rightX":sx+w}));
        }
        None
    }
    fn vertical(&mut self, map: &Value, level: &Value, ts: f64) {
        let l=(self.x/ts).floor() as i64;
        let r=((self.x+self.w-0.0001)/ts).floor() as i64;
        let m=((self.x+self.w*0.5)/ts).floor() as i64;
        if self.vy>=0.0 {
            let b=((self.y+self.h)/ts).floor() as i64;
            let mut ground=f64::INFINITY;
            for cx in [l,r,m] {
                let Some(f)=self.collision_flags(map,level,cx,b,ts) else { continue; };
                if !solid_at(&f,false) { continue; }
                let surface=number(f.get("surfaceY"),b as f64*ts);
                if yes(f.get("passThrough")) && self.y+self.h>surface+10.0 { continue; }
                if self.y+self.h>=surface-0.0001 { ground=ground.min(surface); }
            }
            self.grounded=ground.is_finite();
            if self.grounded { self.y=ground-self.h;self.vy=0.0; }
        } else {
            let t=(self.y/ts).floor() as i64;
            for cx in [l,r,m] {
                let Some(f)=self.collision_flags(map,level,cx,t,ts) else { continue; };
                if !solid_at(&f,true) { continue; }
                let ceiling=number(f.get("ceilingY"),(t+1) as f64*ts);
                if self.y<=ceiling+0.0001 { self.y=ceiling+0.0001;self.vy=0.0;break; }
            }
        }
    }
    fn horizontal(&mut self, map: &Value, level: &Value, ts: f64) {
        if self.vx==0.0 { return; }
        let cx=(if self.vx>0.0 {(self.x+self.w)/ts} else {self.x/ts}).floor() as i64;
        let rows=[(self.y/ts).floor() as i64,((self.y+self.h*0.5)/ts).floor() as i64,
            ((self.y+self.h-0.0001)/ts).floor() as i64];
        for cy in rows {
            let Some(f)=self.collision_flags(map,level,cx,cy,ts) else { continue; };
            if !solid_at(&f,true) { continue; }
            if f.get("surfaceY").is_some() && (self.y+self.h<=number(f.get("surfaceY"),0.0)+0.0001 ||
                self.y>=number(f.get("ceilingY"),0.0)-0.0001) { continue; }
            self.x=if self.vx>0.0 {number(f.get("leftX"),cx as f64*ts)-self.w}
                else {number(f.get("rightX"),(cx+1) as f64*ts)};
            self.vx=0.0;break;
        }
    }
    fn items(&mut self, ts: f64) {
        for i in 0..self.entities.len() {
            let e = &self.entities[i];
            if text(e.get("type")) != "item" || self.collected[i] || !overlaps(self.rect(),entity_rect(e,ts)) { continue; }
            let props = &e["props"];
            self.collected[i] = true;
            self.score += nz(props.get("score"),100.0);
            let tile = text(e.get("tileId")).split(':').last().unwrap_or("");
            let sub = if yes(props.get("kenneyPixelPlatformer")) {
                match tile { "Coin-Frame-1"=>"coin_gold", "Key"=>"key_yellow", "Gem"=>"gem_blue", _=>text(e.get("subtype")) }
            } else { text(e.get("subtype")) };
            let sub = if sub.is_empty() { "item" } else { sub };
            if sub != "1up" { increment(&mut self.inventory,sub); }
            if sub == "coin" || sub.starts_with("coin_") { self.coins += 1; }
            else if sub == "bomb" {
                increment(&mut self.inventory,"bomb"); // JS intentionally increments twice.
                if text(props.get("kenney16SpriteSet")) == "bomb" { increment(&mut self.inventory,"kenney16_bomb"); }
            } else if sub == "1up" { self.lives += 1; }
            else if sub.starts_with("pf_fruit_") { /* Fruit never heals. */ }
            else if sub == "heart" || text(props.get("effect")) == "heal" {
                self.health = (self.health+nz(props.get("hp"),1.0).max(1.0)).min(self.max_health);
            } else if sub.starts_with("key_") {
                let color = if yes(props.get("kenneyPixelPlatformer")) { "yellow" }
                    else { props.get("key_color").and_then(Value::as_str).unwrap_or_else(|| sub.split('_').nth(1).unwrap_or("blue")) };
                self.flags[format!("key_{}",color)] = json!(true);
            } else if sub == "star" { self.star_time = nz(props.get("duration"),10.0); }
        }
    }
    fn springs(&mut self, ts: f64) {
        for i in 0..self.entities.len() {
            let e = &self.entities[i];
            if text(e.get("type")) != "obstacle" || text(e.get("subtype")) != "spring" { continue; }
            let props = &e["props"];
            let tile = text(e.get("tileId"));
            let rotation = number(e.get("rotation"),0.0).rem_euclid(360.0);
            let dir = props.get("kenney16SpringDirection").and_then(Value::as_str).unwrap_or_else(|| {
                if tile.contains("rot90") || rotation==90.0 { "right" }
                else if tile.contains("rot180") || tile=="spring-down" || rotation==180.0 { "down" }
                else if tile.contains("rot270") || rotation==270.0 { "left" } else { "up" }
            });
            let [mut x,mut y,mut w,mut h] = entity_rect(e,ts);
            if self.spring_timers[i]<=0.0 {
                match dir { "right"=>w=ts*0.4, "down"=>h=ts*0.4,
                    "left"=>{x+=w-ts*0.4;w=ts*0.4;}, _=>{y+=h-ts*0.4;h=ts*0.4;} }
            }
            if !overlaps([self.x-2.0,self.y-2.0,self.w+4.0,self.h+4.0],[x,y,w,h]) { continue; }
            let mut force = nz(props.get("force"),750.0);
            if (dir=="left" || dir=="right") && (number(props.get("force"),0.0)==0.0 || force==6000.0) { force=10000.0; }
            force *= ts/32.0;
            let triggered = match dir {
                "down" if self.vy<=0.0 && self.y<=y+h+5.0 => {self.vy=force;self.y=y+h;true},
                "left" if self.vx>=0.0 && self.x+self.w>=x-5.0 => {self.vx=-force;self.x=x-self.w;true},
                "right" if self.vx<=0.0 && self.x<=x+w+5.0 => {self.vx=force;self.x=x+w;true},
                "up" if self.vy>=0.0 && self.y+self.h>=y-5.0 => {self.vy=-force;self.y=y-self.h;true}, _=>false,
            };
            if triggered && self.spring_timers[i]<=0.0 {
                self.spring_timers[i] = if text(props.get("kenney16SpriteSet"))=="spring" {0.16} else {0.5};
            }
        }
    }
    fn goals(&mut self, map: &Value, level: &Value, ts: f64) {
        for i in 0..self.entities.len() {
            let e = &self.entities[i];
            if text(e.get("type")) != "goalpost" || !overlaps(self.rect(),entity_rect(e,ts)) { continue; }
            let sub = text(e.get("subtype"));
            if sub=="save_point" || yes(e.pointer("/props/isCheckpoint")) {
                if self.checkpoint!=Some(i) { self.checkpoint=Some(i);self.spawn=[self.x,self.y]; }
                return;
            }
            // Never silently turn a gated/delayed exit into an ordinary flag.
            if !basic_goal(e) { return; }
            if sub!="sign_exit" || self.x>number(e.get("x"),0.0)*ts+ts*0.5 {
                self.exited=true;self.next_level=text(e.pointer("/props/nextMapId")).to_owned();
            }
            return;
        }
        for cy in (self.y/ts).floor() as i64..=((self.y+self.h-0.001)/ts).floor() as i64 {
            for cx in (self.x/ts).floor() as i64..=((self.x+self.w-0.001)/ts).floor() as i64 {
                for layer in level["layers"].as_array().into_iter().flatten().rev() {
                    if yes(layer.get("visible")) && text(layer.get("type"))=="tile" &&
                        yes(tile_flags(map,layer,cx,cy).and_then(|f| f.get("goal"))) { self.exited=true;return; }
                }
            }
        }
    }
}
fn increment(inv: &mut Value, key: &str) { inv[key]=json!(number(inv.get(key),0.0)+1.0); }
fn entity_rect(e: &Value, ts: f64) -> [f64;4] {
    [number(e.get("x"),0.0)*ts,number(e.get("y"),0.0)*ts,ts,ts]
}
fn basic_goal(e: &Value) -> bool {
    !yes(e.pointer("/props/isCheckpoint")) && e.pointer("/props/kenney16FlagColor").is_none() &&
        !matches!(text(e.get("subtype")), "paired_door"|"locked_door"|"small_door"|"stomper_door"|"pf_trophy")
}
fn tile_flags<'a>(map: &'a Value, layer: &Value, x: i64, y: i64) -> Option<&'a Value> {
    if x<0 || y<0 { return None; }
    let id = layer.get("data")?.get(y as usize)?.get(x as usize)?.as_str()?;
    // An authored tile with no flags defaults to solid, like HTML getTileFlags.
    Some(map.get("tileFlags").and_then(|f|f.get(id)).unwrap_or(&Value::Null))
}
fn flags_at<'a>(map: &'a Value, level: &Value, x: i64, y: i64) -> Option<&'a Value> {
    for layer in level["layers"].as_array().into_iter().flatten().rev() {
        if layer.get("visible").and_then(Value::as_bool)==Some(false) || layer.get("solid").and_then(Value::as_bool)==Some(false) || text(layer.get("type"))!="tile" { continue; }
        if let Some(f)=tile_flags(map,layer,x,y) { return Some(f); }
    }
    None
}
fn solid_at(f: &Value, ignore_one_way: bool) -> bool {
    f.get("solid").and_then(Value::as_bool)!=Some(false) && !yes(f.get("climbable")) &&
        !(ignore_one_way && yes(f.get("passThrough")))
}
fn spring_rect(e: &Value, ts: f64, sprung: bool) -> [f64;4] {
    let [mut x,mut y,mut w,mut h]=entity_rect(e,ts);
    if !sprung {
        match spring_direction(e) { "right"=>w=ts*0.4,"down"=>h=ts*0.4,
            "left"=>{x+=w-ts*0.4;w=ts*0.4;},_=>{y+=h-ts*0.4;h=ts*0.4;} }
    }
    [x,y,w,h]
}
fn spring_direction(e: &Value) -> &str {
    let tile=text(e.get("tileId"));let rotation=number(e.get("rotation"),0.0).rem_euclid(360.0);
    e.pointer("/props/kenney16SpringDirection").and_then(Value::as_str).unwrap_or_else(|| {
        if tile.contains("rot90") || rotation==90.0 {"right"}
        else if tile.contains("rot180") || tile=="spring-down" || rotation==180.0 {"down"}
        else if tile.contains("rot270") || rotation==270.0 {"left"} else {"up"}
    })
}
`;

export const RUST_FIXTURE_SOURCE = String.raw
`// Run: cargo run --bin fixtures < fixture-input.json
// No graphics context or display server is created.
#[path = "../simulation.rs"] mod simulation;
use serde_json::{json, Value};
use std::io::{self, Read};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut source=String::new();io::stdin().read_to_string(&mut source)?;
    let fixture: Value=serde_json::from_str(&source)?;
    let map=&fixture["map"];
    let levels=map["project"]["levels"].as_array().ok_or("missing levels")?;
    let level=levels.iter().find(|l| l.get("id")==map["project"].get("activeLevelId"))
        .or_else(||levels.first()).ok_or("empty levels")?;
    let mut sim=simulation::Simulation::new(map,level);
    let mut trace=Vec::new();
    for input in fixture["inputs"].as_array().ok_or("missing inputs")? {
        sim.step(map,level,simulation::Input::from_json(input),1.0/60.0);
        trace.push(sim.trace());
    }
    println!("{}",json!({"trace":trace}));Ok(())
}
`;
