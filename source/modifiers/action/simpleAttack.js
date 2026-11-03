const createSingleTargetAttack = require('../helpers/createSingleTargetAttack.js');

module.exports = createSingleTargetAttack({
    id: 'simpleAttack',
    damage: 5,
    reachMin: 1,
    reachMax: 1,
    chanceToConnect: 0.85,
});
