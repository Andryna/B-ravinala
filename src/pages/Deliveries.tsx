import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Layout from "@/components/Layout";
import { useToast } from "@/hooks/use-toast";

interface Client {
  id: string;
  nom: string;
}

interface Delivery {
  id: string;
  client_id: string;
  client: { nom: string };
  brioches_livrees: number;
  galettes_livrees: number;
  brioches_remplacees: number;
  galettes_remplacees: number;
  reste_brioches: number;
  reste_galettes: number;
  brioches_payees: number;
  galettes_payees: number;
  date: string;
  vendableBrioches: number;
  vendableGalettes: number;
  nonPayBrioches: number;
  nonPayGalettes: number;
}

const PRIX_BRIOCHE = 400;
const PRIX_GALETTE = 250;

export default function DeliveriesPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>("");
  const [brioches, setBrioches] = useState<number>(0);
  const [galettes, setGalettes] = useState<number>(0);
  const [resteBrioches, setResteBrioches] = useState<number>(0);
  const [resteGalettes, setResteGalettes] = useState<number>(0);
  const [remplaceBrioches, setRemplaceBrioches] = useState<number>(0);
  const [remplaceGalettes, setRemplaceGalettes] = useState<number>(0);
  const [livraisons, setLivraisons] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchClients();
    fetchDeliveries();
  }, []);

  const fetchClients = async () => {
    const { data, error } = await supabase.from("clients").select("id, nom").order("nom");
    if (error) {
      toast({ variant: "destructive", title: "Erreur", description: "Impossible de charger les clients" });
      return;
    }
    setClients(data || []);
  };

  const fetchDeliveries = async () => {
    const { data, error } = await supabase
      .from("transactions")
      .select("*, client:clients(nom)")
      .eq("type", "livraison")
      .order("date", { ascending: false });

    if (error) {
      toast({ variant: "destructive", title: "Erreur", description: "Impossible de charger les livraisons" });
      return;
    }

    const transformed = (data || []).map((tx: any) => {
      const vendableBrioches = (tx.brioches_livrees || 0) + (tx.brioches_remplacees || 0) + (tx.reste_brioches || 0);
      const vendableGalettes = (tx.galettes_livrees || 0) + (tx.galettes_remplacees || 0) + (tx.reste_galettes || 0);
      const nonPayBrioches = vendableBrioches - (tx.brioches_payees || 0);
      const nonPayGalettes = vendableGalettes - (tx.galettes_payees || 0);

      return {
        ...tx,
        vendableBrioches,
        vendableGalettes,
        nonPayBrioches,
        nonPayGalettes,
      };
    });

    setLivraisons(transformed);
  };

const handleAddDelivery = async () => {
  if (!selectedClient) {
    toast({ variant: "destructive", title: "Erreur", description: "Sélectionnez un client" });
    return;
  }

  setLoading(true);
  try {
    // Récupérer la dernière livraison du client
    const { data: lastDeliveries, error: lastError } = await supabase
      .from("transactions")
      .select("*")
      .eq("client_id", selectedClient)
      .eq("type", "livraison")
      .order("date", { ascending: false })
      .limit(1);

    if (lastError) throw lastError;

    const last = lastDeliveries?.[0];

    // Si une livraison précédente existe, mettre à jour ses restes et remplacements
    if (last) {
      const updatedResteBrioches = (last.reste_brioches || 0) + resteBrioches + remplaceBrioches;
      const updatedResteGalettes = (last.reste_galettes || 0) + resteGalettes + remplaceGalettes;
      const updatedBriochesRemplacees = (last.brioches_remplacees || 0) + remplaceBrioches;
      const updatedGalettesRemplacees = (last.galettes_remplacees || 0) + remplaceGalettes;

      const { error: updateError } = await supabase
        .from("transactions")
        .update({
          reste_brioches: updatedResteBrioches,
          reste_galettes: updatedResteGalettes,
          brioches_remplacees: updatedBriochesRemplacees,
          galettes_remplacees: updatedGalettesRemplacees,
        })
        .eq("id", last.id);

      if (updateError) throw updateError;
    }

    // Ajouter la nouvelle livraison sans restes ni remplacés
    const { error: insertError } = await supabase.from("transactions").insert({
      client_id: selectedClient,
      brioches_livrees: brioches,
      galettes_livrees: galettes,
      brioches_remplacees: 0,
      galettes_remplacees: 0,
      reste_brioches: 0,
      reste_galettes: 0,
      brioches_payees: 0,
      galettes_payees: 0,
      type: "livraison",
      date: new Date().toISOString(),
    });

    if (insertError) throw insertError;

    toast({ title: "Livraison enregistrée et précédente mise à jour" });

    // Reset formulaire
    setBrioches(0);
    setGalettes(0);
    setResteBrioches(0);
    setResteGalettes(0);
    setRemplaceBrioches(0);
    setRemplaceGalettes(0);

    fetchDeliveries();
  } catch (err) {
    toast({
      variant: "destructive",
      title: "Erreur",
      description: err instanceof Error ? err.message : "Erreur inconnue",
    });
  } finally {
    setLoading(false);
  }
};



  return (
    <Layout userRole="livreur">
      <div className="max-w-3xl mx-auto space-y-6 pb-20">
        <h1 className="text-2xl font-bold">Livraisons</h1>

        {/* === Formulaire de livraison === */}
        <div className="space-y-4">
          <Label>Client</Label>
          <Select value={selectedClient} onValueChange={setSelectedClient}>
            <SelectTrigger><SelectValue placeholder="Sélectionner un client" /></SelectTrigger>
            <SelectContent>
              {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.nom}</SelectItem>)}
            </SelectContent>
          </Select>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label>Brioches livrées</Label>
              <Input type="number" min={0} value={brioches} onChange={e => setBrioches(Number(e.target.value))} />
            </div>
            <div>
              <Label>Brioches remplacées</Label>
              <Input type="number" min={0} value={remplaceBrioches} onChange={e => setRemplaceBrioches(Number(e.target.value))} />
            </div>
            <div>
              <Label>Brioches restantes</Label>
              <Input type="number" min={0} value={resteBrioches} onChange={e => setResteBrioches(Number(e.target.value))} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label>Galettes livrées</Label>
              <Input type="number" min={0} value={galettes} onChange={e => setGalettes(Number(e.target.value))} />
            </div>
            <div>
              <Label>Galettes remplacées</Label>
              <Input type="number" min={0} value={remplaceGalettes} onChange={e => setRemplaceGalettes(Number(e.target.value))} />
            </div>
            <div>
              <Label>Galettes restantes</Label>
              <Input type="number" min={0} value={resteGalettes} onChange={e => setResteGalettes(Number(e.target.value))} />
            </div>
          </div>

          <Button onClick={handleAddDelivery} disabled={loading} className="w-full">
            {loading ? "Enregistrement..." : "Ajouter la livraison"}
          </Button>
        </div>

        {/* === Liste des livraisons === */}
        <div className="space-y-4">
          {livraisons.map(tx => (
            <Card key={tx.id}>
              <CardHeader>
                <CardTitle>{tx.client.nom}</CardTitle>
              </CardHeader>
              <CardContent>
                <p>Date: {new Date(tx.date).toLocaleString()}</p>
                <p>Brioches vendables: {tx.vendableBrioches}, Non payées: {tx.nonPayBrioches} ({tx.nonPayBrioches * PRIX_BRIOCHE} Ar)</p>
                <p>Galettes vendables: {tx.vendableGalettes}, Non payées: {tx.nonPayGalettes} ({tx.nonPayGalettes * PRIX_GALETTE} Ar)</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </Layout>
  );
}
