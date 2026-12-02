function GetKingdominionRole(guild) {
    return guild?.roles?.cache?.find(role =>
        typeof role.name === 'string' && role.name.toLowerCase() === 'kingdominion',
    );
}

function GetKingdominionRoleMention(guild) {
    const role = GetKingdominionRole(guild);
    if (!role) {
        return undefined;
    }

    return {
        mention: `<@&${role.id}>`,
        allowedMentions: { roles: [role.id] },
    };
}

module.exports = { GetKingdominionRole, GetKingdominionRoleMention };
