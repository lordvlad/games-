/** The tag tree shared by all languages: `name < parent @tier abstract`. */
export const tagTree = `
# groups (siblings under one group are 'close', different groups 'far'), then categories
g-food @2
g-animals @2
g-transport @2
g-clothes @2
g-things @2
g-people @2
g-places @2
g-plants @2
g-colours @2 abstract
g-feelings @3 abstract
g-verbs-do @2 abstract
g-verbs-sense @3 abstract
g-size @2 abstract
g-speed @2 abstract
g-stuff @3 abstract
g-shapes @2 abstract
g-weather @2 abstract
g-units @3 abstract
fruit < g-food @2
vegetable < g-food @2
drink < g-food @2
sweet < g-food @2
meal < g-food @2
mammal < g-animals @2
farm < g-animals @2
bird < g-animals @2
fish < g-animals @2
insect < g-animals @2
reptile < g-animals @2
landvehicle < g-transport @2
aircraft < g-transport @2
boat < g-transport @2
clothes < g-clothes @2
furniture < g-things @2
kitchenware < g-things @2
tool < g-things @2
toy < g-things @2
ball < g-things @2
gadget < g-things @2
fixture < g-things @2
school < g-things @2
instrument < g-things @2
body < g-people @2
job < g-people @2
family < g-people @2
building < g-places @2
flower < g-plants @2
tree < g-plants @2
greenery < g-plants @2
colour < g-colours @2 abstract
feelgood < g-feelings @3 abstract
feelbad < g-feelings @3 abstract
move < g-verbs-do @2 abstract
speak < g-verbs-sense @3 abstract
look < g-verbs-sense @3 abstract
eat < g-verbs-do @2 abstract
big < g-size @2 abstract
tiny < g-size @2 abstract
fast < g-speed @2 abstract
slow < g-speed @2 abstract
material < g-stuff @3 abstract
shape < g-shapes @2 abstract
weather < g-weather @2 abstract
space < g-weather @2
timeunit < g-units @3 abstract
lengthunit < g-units @3 abstract
weightunit < g-units @3 abstract
`;
