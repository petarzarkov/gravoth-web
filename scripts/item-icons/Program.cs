// Every item base and unique the game's Core knows, by the name the build snapshot sends (GearItem.base, and a unique's name),
// with the icon key the game draws it with (Gravoth.Game.Content.ItemIconAtlas.For: a unique's own "unique/<id>#0" when baked,
// else its own visual id, else its base's). scripts/item-icons.py matches the keys against the baked atlas.
//   dotnet run -- <out.json>
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Gravoth.Core.Content;
using Gravoth.Core.Items;

// The card's kind line after the rarity ("Rare Two-Handed Weapon", "Magic Ring"): ItemText.KindName, which needs an Item, by base.
static string KindOf(ItemBaseDef b) => b.Slot.Kind() switch
{
    ItemSlot.MainHand => b.WeaponClass switch
    {
        WeaponClass.Bow => "Bow",
        WeaponClass.Caster => b.TwoHanded ? "Staff" : "Wand",
        _ => b.TwoHanded ? "Two-Handed Weapon" : "One-Handed Weapon",
    },
    ItemSlot.OffHand => b.WeaponClass == WeaponClass.Quiver ? "Quiver" : "Shield",
    var k => ItemText.SlotName(k),
};

var bases = ItemBases.Known
    .Select(b => new { id = b.Id, name = b.Name, slot = b.Slot.ToString(), kind = KindOf(b), twoHanded = b.TwoHanded, visual = b.VisualId })
    .ToList();
var uniques = Uniques.Known
    .Select(u => new
    {
        id = u.Id,
        name = u.Name,
        visual = u.VisualId,
        bases = u.Bases.Where(b => b != null).Select(b => b.Name).ToList(),
    })
    .ToList();
File.WriteAllText(args[0], JsonSerializer.Serialize(new { bases, uniques }, new JsonSerializerOptions { WriteIndented = true }));
System.Console.WriteLine($"bases {bases.Count} uniques {uniques.Count}");
