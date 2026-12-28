// Writes real saves with the game's own SaveCodec, so the rules checker reads saves the game itself could have written. Groups
// separated by "+": a file name, 1 to sign the heroes' board records (0 for none), then seven arguments a hero: name class level
// chartTier pitFloor ruin hardcore(0/1). The pit floor is the old Bone Pit's, kept frozen on the hero since v0.15 (decision 294);
// the Ruin is cleared on tier-16 maps one step at a time, as the Chart Table offers it (decision 313). With records, the save gets
// its id and witnessed bests the way the game makes them (BoardRules.Backfill, then TryRecord for each hero's facts), signed with a
// test key the checker does not hold, so it reports them "unchecked". The end-to-end run posts records against save.txt and uploads
// the realm-*.txt files as online realms.
//   dotnet run -- <out dir> save.txt 0 Ashgrove barbarian 58 9 0 0 0 + realm.txt 1 Ember barbarian 60 0 60 52 1
using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Gravoth.Core.Characters;
using Gravoth.Core.Content;
using Gravoth.Core.Content.Charts;
using Gravoth.Core.Feats;
using Gravoth.Core.World;

var outDir = args[0];
int at = 1;
while (at < args.Length)
{
    string file = args[at++];
    bool records = args[at++] == "1";
    var slots = new SaveSlots();
    var made = new System.Collections.Generic.List<(CharacterSave Hero, int Tier, int Pit, int Ruin)>();
    while (at < args.Length && args[at] != "+")
    {
        string name = args[at], cls = args[at + 1];
        int level = int.Parse(args[at + 2]), tier = int.Parse(args[at + 3]), pit = int.Parse(args[at + 4]), ruin = int.Parse(args[at + 5]);
        bool hardcore = args[at + 6] == "1";
        at += 7;
        var status = slots.TryCreate(name, Enum.Parse<ClassId>(cls, true), "male", "hair_01", StartingKits.Melee, hardcore, out var c);
        if (status != CreateStatus.Ok) throw new Exception($"create {name}: {status}");
        c.Level = level;
        c.Atlas.HighestTier = tier;
        c.LegacyPitFloor = pit;
        if (ruin > 0)
            for (int step = 0; step <= ruin; step++) ClearMap(c, step); // the first tier-16 clear opens the dial
        made.Add((c, tier, pit, ruin));
        Console.Error.WriteLine($"hero {file} {c.Id} {c.Name} {c.Class} level {c.Level} tier {c.Atlas.HighestTier} pit {pit} ruin {c.Ruin.SeasonBest}{(hardcore ? " hardcore" : "")}");
    }
    if (at < args.Length) at++; // the "+"
    if (records)
    {
        var witness = new TestWitness();
        BoardRules.Backfill(slots, witness, 7, 11);
        foreach (var (c, tier, pit, ruin) in made)
        {
            if (pit > 0) BoardRules.TryRecord(slots, Boards.PitFloor, pit, c, witness);
            if (tier > 0) BoardRules.TryRecord(slots, Boards.ChartTier, tier, c, witness);
            if (ruin > 0) BoardRules.TryRecord(slots, Boards.Ruin, ruin, c, witness);
            if (c.Ruin.SeasonFastestMs > 0) BoardRules.TryRecord(slots, Boards.Ruin25, c.Ruin.SeasonFastestMs, c, witness);
        }
        foreach (var r in slots.Bests.Records) Console.Error.WriteLine($"best {file} {r.Board} {r.Value} {r.CharacterId}");
    }
    File.WriteAllText(Path.Combine(outDir, file), SaveCodec.Encode(slots));
}

// A tier-16 map placed on the Table at a Ruin and cleared, by the game's own rules: the higher the Ruin, the faster the clear.
static void ClearMap(CharacterSave c, int ruin)
{
    int place = AtlasPlaces.All.First(p => !AtlasPlaces.IsCornerHall(p));
    if (!c.Charts.TryAdd(new ChartRecord(ChartIds.MaxTier, place, PitModifiers.None, (ulong)ruin + 1))) throw new Exception("no room for the chart");
    var run = ChartTable.Open(c, c.Charts.Count - 1, null, ruin) ?? throw new Exception($"{c.Name} may not take Ruin {ruin}");
    ChartTable.Clear(c, run, 600_000 - ruin * 1_000);
}

/// <summary>The game's witness with a test key (the release key never leaves its file outside the repo).</summary>
internal sealed class TestWitness : IBoardWitness
{
    private static readonly byte[] Key = Encoding.UTF8.GetBytes("gravoth e2e board key, never the release key");
    public bool CanSign => true;
    public string Sign(string message)
    {
        using var h = new HMACSHA256(Key);
        return Convert.ToHexString(h.ComputeHash(Encoding.UTF8.GetBytes(message))).ToLowerInvariant();
    }
}
