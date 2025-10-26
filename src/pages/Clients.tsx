import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Plus, Edit2, Trash2 } from "lucide-react";
import Layout from "@/components/Layout";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

interface ClientWithDebt {
  id: string;
  nom: string;
  contact?: string;
  adresse?: string;
  nonPayBrioches: number;
  nonPayGalettes: number;
  vendableBrioches: number;
  vendableGalettes: number;
  briochesRemplacees: number;
  galettesRemplacees: number;
  totalMonetaire: number;
}

export default function Clients() {
  const [clients, setClients] = useState<ClientWithDebt[]>([]);
  const [newClient, setNewClient] = useState({ nom: "", contact: "", adresse: "" });
  const [editClient, setEditClient] = useState<ClientWithDebt | null>(null);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [totals, setTotals] = useState({
    totalBriochesNonPay: 0,
    totalGalettesNonPay: 0,
    totalBriochesVendable: 0,
    totalGalettesVendable: 0,
    totalMonetaire: 0,
  });
  const { toast } = useToast();

  const PRIX_BRIOCHE = 400;
  const PRIX_GALETTE = 250;

  useEffect(() => {
    fetchClients();
  }, []);

  const copyNumber = (num: string) => {
    navigator.clipboard.writeText(num);
    toast({
      title: "Numéro copié",
      description: num,
    });
  };

  const fetchClients = async () => {
    const { data: clientsData, error: clientsError } = await supabase
      .from("clients")
      .select("id, nom, contact, adresse");

    if (clientsError) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Impossible de charger les clients",
      });
      return;
    }

    const clientsWithDebt: ClientWithDebt[] = [];
    let totalBriochesNonPay = 0;
    let totalGalettesNonPay = 0;
    let totalBriochesVendable = 0;
    let totalGalettesVendable = 0;
    let totalMonetaire = 0;

    for (const client of clientsData || []) {
      const { data: txData } = await supabase
        .from("transactions")
        .select(
          "brioches_livrees, brioches_remplacees, reste_brioches, brioches_payees, galettes_livrees, galettes_remplacees, reste_galettes, galettes_payees"
        )
        .eq("client_id", client.id);

      let nonPayBrioches = 0;
      let nonPayGalettes = 0;
      let vendableBrioches = 0;
      let vendableGalettes = 0;
      let briochesRemplacees = 0;
      let galettesRemplacees = 0;
      let totalClientMonetaire = 0;

      for (const tx of txData || []) {
        // === Correction : vendables et non payées soustraient les payées ===
        const vendableB =
          (tx.reste_brioches || 0) +
          (tx.brioches_livrees || 0) -
          (tx.brioches_remplacees || 0) -
          (tx.brioches_payees || 0);

        const vendableG =
          (tx.reste_galettes || 0) +
          (tx.galettes_livrees || 0) -
          (tx.galettes_remplacees || 0) -
          (tx.galettes_payees || 0);

        const nonPayB =
          (tx.reste_brioches || 0) +
          (tx.brioches_livrees || 0) -
          (tx.brioches_remplacees || 0) -
          (tx.brioches_payees || 0);

        const nonPayG =
          (tx.reste_galettes || 0) +
          (tx.galettes_livrees || 0) -
          (tx.galettes_remplacees || 0) -
          (tx.galettes_payees || 0);

        nonPayBrioches += Math.max(nonPayB, 0);
        nonPayGalettes += Math.max(nonPayG, 0);
        vendableBrioches += Math.max(vendableB, 0);
        vendableGalettes += Math.max(vendableG, 0);
        briochesRemplacees += tx.brioches_remplacees || 0;
        galettesRemplacees += tx.galettes_remplacees || 0;
        totalClientMonetaire +=
          Math.max(nonPayB, 0) * PRIX_BRIOCHE +
          Math.max(nonPayG, 0) * PRIX_GALETTE;
      }

      totalBriochesNonPay += nonPayBrioches;
      totalGalettesNonPay += nonPayGalettes;
      totalBriochesVendable += vendableBrioches;
      totalGalettesVendable += vendableGalettes;
      totalMonetaire += totalClientMonetaire;

      clientsWithDebt.push({
        id: client.id,
        nom: client.nom,
        contact: client.contact,
        adresse: client.adresse,
        nonPayBrioches,
        nonPayGalettes,
        vendableBrioches,
        vendableGalettes,
        briochesRemplacees,
        galettesRemplacees,
        totalMonetaire: totalClientMonetaire,
      });
    }

    setTotals({
      totalBriochesNonPay,
      totalGalettesNonPay,
      totalBriochesVendable,
      totalGalettesVendable,
      totalMonetaire,
    });

    clientsWithDebt.sort((a, b) => b.totalMonetaire - a.totalMonetaire);
    setClients(clientsWithDebt);
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.from("clients").insert({
        nom: newClient.nom.trim(),
        contact: newClient.contact.trim(),
        adresse: newClient.adresse.trim(),
      });
      if (error) throw error;
      toast({ title: "Client ajouté" });
      setNewClient({ nom: "", contact: "", adresse: "" });
      setDialogOpen(false);
      fetchClients();
    } catch (error) {
      toast({ variant: "destructive", title: "Erreur", description: "Impossible d'ajouter le client" });
    } finally {
      setLoading(false);
    }
  };

  const openEditDialog = (client: ClientWithDebt) => {
    setEditClient(client);
    setEditDialogOpen(true);
  };

  const handleEditClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editClient) return;
    const { error } = await supabase
      .from("clients")
      .update({
        nom: editClient.nom,
        contact: editClient.contact,
        adresse: editClient.adresse,
      })
      .eq("id", editClient.id);
    if (error) {
      toast({ variant: "destructive", title: "Erreur", description: "Échec de la modification" });
      return;
    }
    toast({ title: "Client modifié" });
    setEditDialogOpen(false);
    fetchClients();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Supprimer ce client ?")) return;
    const { error } = await supabase.from("clients").delete().eq("id", id);
    if (error) {
      toast({ variant: "destructive", title: "Erreur", description: "Impossible de supprimer le client" });
    } else {
      toast({ title: "Client supprimé" });
      fetchClients();
    }
  };

  return (
    <Layout userRole="gerant">
      <div className="space-y-6 pb-20">
        {/* === Totaux globaux === */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-red-50">
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Brioches mbola tsy voaray vola</p>
              <p className="text-lg font-bold">
                {totals.totalBriochesNonPay} ({(totals.totalBriochesNonPay * PRIX_BRIOCHE).toLocaleString()} Ar)
              </p>
            </CardContent>
          </Card>
          <Card className="bg-red-50">
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Galettes mbola tsy voaray vola</p>
              <p className="text-lg font-bold">
                {totals.totalGalettesNonPay} ({(totals.totalGalettesNonPay * PRIX_GALETTE).toLocaleString()} Ar)
              </p>
            </CardContent>
          </Card>
          {/* <Card className="bg-green-50">
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Brioches vendables</p>
              <p className="text-lg font-bold">{totals.totalBriochesVendable}</p>
            </CardContent>
          </Card> */}
          {/* <Card className="bg-green-50">
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Galettes vendables</p>
              <p className="text-lg font-bold">{totals.totalGalettesVendable}</p>
            </CardContent>
          </Card> */}
        </div>

        {/* === Liste des clients === */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Fisy Clients</h1>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-2" />Client vaovao</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Hampiditra client vaovao</DialogTitle></DialogHeader>
              <form onSubmit={handleAddClient} className="space-y-3">
                <div><Label>Anarana</Label><Input value={newClient.nom} onChange={(e) => setNewClient({ ...newClient, nom: e.target.value })} required /></div>
                <div><Label>Finday</Label><Input type="tel" value={newClient.contact} onChange={(e) => setNewClient({ ...newClient, contact: e.target.value })} /></div>
                <div><Label>Adresy</Label><Input value={newClient.adresse} onChange={(e) => setNewClient({ ...newClient, adresse: e.target.value })} /></div>
                <Button type="submit" className="w-full" disabled={loading}>{loading ? "Manoratra..." : "OK"}</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {clients.map((client) => (
          <Card key={client.id}>
            <CardHeader className="pb-3 flex justify-between items-start">
              <div>
                <CardTitle className="text-lg">{client.nom}</CardTitle>
                {client.contact && (
                  <div
                    className="text-sm text-muted-foreground space-x-2 mt-1"
                    onContextMenu={(e) => { e.preventDefault(); copyNumber(client.contact!); }}
                  >
                    <a href={`tel:${client.contact}`} className="text-blue-600 hover:underline">📞 {client.contact}</a>
                    <span>•</span>
                    <a href={`sms:${client.contact}`} className="text-green-600 hover:underline">💬 SMS</a>
                  </div>
                )}
                {client.adresse && <p className="text-sm text-muted-foreground mt-1">📍 {client.adresse}</p>}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="icon" onClick={() => openEditDialog(client)}><Edit2 className="w-4 h-4" /></Button>
                <Button variant="destructive" size="icon" onClick={() => handleDelete(client.id)}><Trash2 className="w-4 h-4" /></Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <p>🥐 Brioches mbola tsy azo vola : {client.nonPayBrioches} ({(client.nonPayBrioches * PRIX_BRIOCHE).toLocaleString()} Ar)</p>
                <p>🫓 Galettes mbola tsy azo vola : {client.nonPayGalettes} ({(client.nonPayGalettes * PRIX_GALETTE).toLocaleString()} Ar)</p>
              </div>
              <div className="grid grid-cols-2 gap-4 border-t pt-2">
                <p>Brioches mbola any amin'ny client : {client.vendableBrioches}</p>
                <p>Galettes mbola any amin'ny client : {client.vendableGalettes}</p>
              </div>
              <div className="grid grid-cols-2 gap-4 border-t pt-2">
                <p>Brioches niverina : {client.briochesRemplacees}</p>
                <p>Galettes niverina : {client.galettesRemplacees}</p>
              </div>
              <div className="pt-2 border-t">
                <p className="text-sm text-muted-foreground">Fitambaran'ny vola mbola tsy azo</p>
                <p className="text-2xl font-bold text-primary">{client.totalMonetaire.toLocaleString()} Ar</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* === Dialog modification === */}
      {editClient && (
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Hanova ny client</DialogTitle></DialogHeader>
            <form onSubmit={handleEditClient} className="space-y-3">
              <div><Label>Anarana</Label><Input value={editClient.nom} onChange={(e) => setEditClient({ ...editClient, nom: e.target.value })} required /></div>
              <div><Label>Finday</Label><Input type="tel" value={editClient.contact || ""} onChange={(e) => setEditClient({ ...editClient, contact: e.target.value })} /></div>
              <div><Label>Adresy</Label><Input value={editClient.adresse || ""} onChange={(e) => setEditClient({ ...editClient, adresse: e.target.value })} /></div>
              <Button type="submit" className="w-full">OK</Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </Layout>
  );
}
