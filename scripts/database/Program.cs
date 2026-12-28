// The website's game database (apps/web/src/content/database): every skill and support a hero can get, in the words of the game's
// own cards (Gravoth.Core.Skills.SkillText), so a page says what the game says.
//   dotnet run -- <game version> <out dir>
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Gravoth.Core.Content;
using Gravoth.Core.Skills;
using Gravoth.Core.Stats;

// The SKILLS screen's words (Gravoth.Game.UI.SkillPanel: its filter chips, NeedText, SlotName).
static string StyleOf(SkillDef d) => d.IsPotion ? "Potion" : d.Style switch
{
    SkillStyle.Blade => "Blades",
    var s => s.ToString(),
};

static string NeedOf(WeaponNeed need) => need switch
{
    WeaponNeed.Melee => "a melee weapon",
    WeaponNeed.Bow => "a bow",
    WeaponNeed.Shield => "a shield",
    WeaponNeed.Dagger => "a dagger",
    WeaponNeed.OneHandedMelee => "a one-handed melee weapon",
    WeaponNeed.Spear => "a spear or javelin",
    WeaponNeed.Reach => "a spear, javelin or polearm",
    _ => "any weapon",
};

static List<string> TagsOf(Tags tags)
{
    var list = new List<string>();
    for (int bit = 0; bit < Tags.Width; bit++)
    {
        var t = Tags.Bit(bit);
        // A skill's own bit names that one skill, not a kind: the game never shows it either.
        if ((tags & t) == Tags.None || (t & Tags.SkillBits) != Tags.None) continue;
        list.Add(t.ToString());
    }
    return list;
}

// Where a skill goes: its own row, or the main slot and the ring's (a skill with no attack to hold down takes a ring slot only).
static string SlotOf(SkillDef d) => d.IsMovement ? "The movement slot" : d.IsAura ? "The aura row" : d.MainSlotAllowed ? "The main slot or a ring slot" : "A ring slot";

// "Fits damaging skills (31 skills)." names the kind; the page lists the skills themselves.
static string FitsOf(SupportDef s) => Regex.Match(SkillText.Fits(s), @"^Fits (.+?)( \(\d+ skills\)|: .+)?\.$").Groups[1].Value;

// What the kind leaves out: "needs a melee attack with a cost" (Blood Price, which only says it fits skills with a mana cost).
static string NeedsOf(SupportDef s) =>
    s.ExcludedText ?? (s.NeedText != null && s.NeedText.Contains("melee") && !FitsOf(s).Contains("melee") ? s.NeedText : null);

int top = SkillTuning.MaxSkillLevel;
var skills = HeroSkills.Available.Where(s => s.Live).ToList();
var book = skills.Select(d => new
{
    id = d.Key,
    name = d.Name,
    style = StyleOf(d),
    slot = SlotOf(d),
    stone = d.StoneLevel,
    weapon = NeedOf(d.WeaponNeed),
    tags = TagsOf(d.Tags),
    // A skill starts at the level of the stone it is cut from.
    first = SkillText.What(d, d.StoneLevel),
    top = SkillText.What(d, top),
    terms = SkillText.Terms(d, d.StoneLevel),
}).ToList();

var supports = Supports.All.Select(s => new
{
    id = s.Id,
    name = s.Name,
    stone = s.StoneLevel,
    category = s.Category.ToString(),
    fits = FitsOf(s),
    needs = NeedsOf(s),
    // A support starts at the tier of the lowest stone that cuts it, so a card below that tier is one nobody can have.
    firstTier = SupportTuning.FirstTier(s),
    tiers = Enumerable.Range(SupportTuning.FirstTier(s), SupportTuning.TopTier - SupportTuning.FirstTier(s) + 1).Select(t => SkillText.CardText(s.AtTier(t))).ToList(),
    skills = skills.Where(s.Fits).Select(k => k.Key).ToList(),
}).ToList();

var options = new JsonSerializerOptions { WriteIndented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };
void Write(string name, object data) => File.WriteAllText(Path.Combine(args[1], name), JsonSerializer.Serialize(data, options) + "\n");
Write("skills.json", new { version = args[0], topLevel = top, skills = book });
Write("supports.json", new { version = args[0], levelsPerTier = SupportTuning.LevelsPerTier, supports });
Console.WriteLine($"{args[0]}: {book.Count} skills, {supports.Count} supports");
