import * as c from './core.js';
const str={type:'string'}, num={type:'number'}, integer={type:'integer'}, bool={type:'boolean'};
const obj=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
const defs=[
 ['search_restaurants','Find open restaurants in the user city with safe matching dishes. Filters apply to the same dish.',obj({cuisine:str,name:str,min_rating:num,max_price:num,spice_level:integer,max_eta:integer})],
 ['get_menu','Get diet- and allergen-safe menu for a restaurant.',obj({restaurant_id:str},['restaurant_id'])],
 ['add_to_cart','Add a dish, set quantity, remove a dish, or clear cart. One restaurant per cart.',obj({dish_id:str,quantity:integer,mode:{type:'string',enum:['add','set','remove','clear']}},[])],
 ['view_cart','View current cart and total.',obj()],
 ['preview_order','Preview cart and generate a short-lived confirmation ID. Show preview to user and wait for approval.',obj()],
 ['place_order','Place an order using a valid preview confirmation ID. Only call after explicit user approval.',obj({confirmation_id:str,confirm_over_2000:bool,confirm_over_budget:bool},['confirmation_id'])],
 ['track_order','Get current status of your order.',obj({order_id:str},['order_id'])],
 ['cancel_order','Cancel an eligible order.',obj({order_id:str},['order_id'])]
];
const array=items=>({type:'array',items});
const dishSchema=obj({id:str,restaurant_id:str,name:str,veg_type:{type:'string',enum:['veg','egg','nonveg']},jain_friendly:bool,spice_level:integer,allergens:array(str),price:num,prep_minutes:integer,rating:num,eta_minutes:integer});
const cartItem=obj({dish_id:str,quantity:integer,name:str,price:num,subtotal:num,eta_minutes:integer});
const cartProps={items:array(cartItem),total:num,version:integer,restaurant_id:{type:['string','null']}};
const restaurantSchema={type:'object',properties:{id:str,name:str,city:str,cuisine:str,lat:num,lng:num,rating:num,is_open:bool,min_price:num,min_eta:integer,matching_dishes:integer}};
const outputs={search_restaurants:array(restaurantSchema),get_menu:obj({restaurant:obj({id:str,name:str,is_open:bool,cuisine:str}),dishes:array(dishSchema)}),add_to_cart:obj(cartProps),view_cart:obj(cartProps),preview_order:obj({...cartProps,confirmation_id:str,expires_in_seconds:integer,requires_confirmation:bool,over_2000:bool,over_budget:bool}),place_order:obj({order_id:str,status:str,total:num}),track_order:obj({order_id:str,status:str,total:num,items:array(cartItem),restaurant_id:str,created:num}),cancel_order:obj({order_id:str,status:str})};
// Results are wrapped in an object to satisfy MCP structured content requirements.
export const tools=defs.map(([name,description,inputSchema])=>({name,description,inputSchema,outputSchema:{type:'object',properties:{result:outputs[name]},required:['result']}}));
function validate(schema,a){if(!a||typeof a!=='object'||Array.isArray(a))throw Error('Invalid arguments');for(let k of schema.required||[])if(a[k]==null)throw Error('Missing '+k);for(let [k,v] of Object.entries(a)){let s=schema.properties[k];if(!s)throw Error('Unknown argument '+k);if(s.type==='integer'?!Number.isInteger(v):typeof v!==s.type)throw Error('Invalid '+k);if(s.enum&&!s.enum.includes(v))throw Error('Invalid '+k)}}
export function call(u,name,a={}){let t=tools.find(t=>t.name===name);if(!t)throw Error('Unknown tool');validate(t.inputSchema,a);switch(name){case 'search_restaurants':return c.search(u,a);case 'get_menu':return c.menu(u,a.restaurant_id);case 'add_to_cart':if(a.mode==='clear')return c.clearCart(u);if(!a.dish_id)throw Error('dish_id required');return c.changeCart(u,a.dish_id,a.quantity??1,a.mode??'add');case 'view_cart':return c.cart(u);case 'preview_order':return c.preview(u);case 'place_order':return c.place(u,a.confirmation_id,a.confirm_over_2000,a.confirm_over_budget);case 'track_order':return c.track(u,a.order_id);case 'cancel_order':return c.cancel(u,a.order_id)}}
