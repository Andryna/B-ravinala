import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle } from "lucide-react";
import Layout from "@/components/Layout";

interface Client {
  id: string;
  nom: string;
}

interface DebtInfo {
  dette_monetaire: number;
  statut_dette: string;
}

export default function Transaction() {
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>("");
  const [type, setType] = useState<"livraison" | "paiement">("livraison");
  const [brioches, setBrioches] = useState("");
  const [galettes, setGalettes] = useState("");
  const [briochesRemplacees, setBriochesRemplacees] = useState("");
  const [galettesRemplacees, setGalettesRemplacees] = useState("");
  const [montant, setMontant] = useState("");
  const [debtInfo, setDebtInfo] = useState<DebtInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [userRole, setUserRole] = useState<"livreur" | "gerant" | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchClients();
    fetchUserRole();
  }, []);

  useEffect(() => {
    if (selectedClient) {
      fetchDebtInfo(selectedClient);
    }
  }, [selectedClient]);

  const fetchUserRole = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .single();

    if (data) {
      setUserRole(data.role as "livreur" | "gerant");
    }
  };

  const fetchClients = async () => {
    const { data, error } = await supabase
      .from("clients")
      .select("id, nom")
      .order("nom");

    if (error) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Impossible de charger les clients",
      });
    } else {
      setClients(data || []);
    }
  };

  const fetchDebtInfo = async (clientId: string) => {
    const { data, error } = await supabase.rpc("calculate_client_debt", {
      client_uuid: clientId,
    });

    if (error) {
      console.error("Error fetching debt info:", error);
    } else if (data && data.length > 0) {
      setDebtInfo({
        dette_monetaire: Number(data[0].dette_monetaire),
        statut_dette: data[0].statut_dette,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (!selectedClient) {
        throw new Error("Veuillez sélectionner un client");
      }

      if (debtInfo && debtInfo.statut_dette === "ALERTE MAX" && type === "livraison") {
        throw new Error("Dette maximale atteinte ! Aucune nouvelle livraison autorisée.");
      }

      const { data: { user } } = await supabase.auth.getUser();

      const { error } = await supabase.from("transactions").insert({
        client_id: selectedClient,
        type,
        brioches_livrees: type === "livraison" ? parseInt(brioches || "0") : 0,
        galettes_livrees: type === "livraison" ? parseInt(galettes || "0") : 0,
        brioches_remplacees: type === "livraison" ? parseInt(briochesRemplacees || "0") : 0,
        galettes_remplacees: type === "livraison" ? parseInt(galettesRemplacees || "0") : 0,
        montant_paye: type === "paiement" ? parseFloat(montant || "0") : 0,
        created_by: user?.id,
      });

      if (error) throw error;

      toast({
        title: "Transaction enregistrée",
        description: "La transaction a été enregistrée avec succès",
      });

      // Reset form
      setBrioches("");
      setGalettes("");
      setBriochesRemplacees("");
      setGalettesRemplacees("");
      setMontant("");
      if (selectedClient) {
        fetchDebtInfo(selectedClient);
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: error instanceof Error ? error.message : "Impossible d'enregistrer la transaction",
      });
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (statut: string) => {
    if (statut === "ALERTE MAX") {
      return <Badge className="bg-alert text-alert-foreground">ALERTE MAX</Badge>;
    } else if (statut === "DUE") {
      return <Badge className="bg-warning text-warning-foreground">DUE</Badge>;
    } else {
      return <Badge className="bg-success text-success-foreground">OK</Badge>;
    }
  };

  return (
    <Layout userRole={userRole}>
      <div className="max-w-2xl mx-auto space-y-6">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Nouvelle Transaction</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="client">Client</Label>
                <Select value={selectedClient} onValueChange={setSelectedClient}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un client" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((client) => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {debtInfo && (
                <Card className="border-2">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">Dette actuelle</p>
                        <p className="text-3xl font-bold">{debtInfo.dette_monetaire.toLocaleString()} Ar</p>
                      </div>
                      {getStatusBadge(debtInfo.statut_dette)}
                    </div>
                    {debtInfo.statut_dette === "ALERTE MAX" && (
                      <div className="mt-4 flex items-start gap-2 rounded-lg bg-alert/10 p-3">
                        <AlertCircle className="h-5 w-5 text-alert mt-0.5" />
                        <p className="text-sm text-alert">
                          Dette maximale atteinte ! Aucune nouvelle livraison ne peut être enregistrée.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              <div className="space-y-2">
                <Label htmlFor="type">Type de transaction</Label>
                <Select value={type} onValueChange={(value) => setType(value as "livraison" | "paiement")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="livraison">Livraison</SelectItem>
                    <SelectItem value="paiement">Paiement</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {type === "livraison" && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="brioches">Brioches livrées (400 Ar/unité)</Label>
                    <Input
                      id="brioches"
                      type="number"
                      min="0"
                      value={brioches}
                      onChange={(e) => setBrioches(e.target.value)}
                      placeholder="Quantité"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="galettes">Galettes livrées (250 Ar/unité)</Label>
                    <Input
                      id="galettes"
                      type="number"
                      min="0"
                      value={galettes}
                      onChange={(e) => setGalettes(e.target.value)}
                      placeholder="Quantité"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="briochesRemplacees">Brioches remplacées (gratuit)</Label>
                    <Input
                      id="briochesRemplacees"
                      type="number"
                      min="0"
                      value={briochesRemplacees}
                      onChange={(e) => setBriochesRemplacees(e.target.value)}
                      placeholder="Quantité"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="galettesRemplacees">Galettes remplacées (gratuit)</Label>
                    <Input
                      id="galettesRemplacees"
                      type="number"
                      min="0"
                      value={galettesRemplacees}
                      onChange={(e) => setGalettesRemplacees(e.target.value)}
                      placeholder="Quantité"
                    />
                  </div>
                </>
              )}

              {type === "paiement" && (
                <div className="space-y-2">
                  <Label htmlFor="montant">Montant (Ar)</Label>
                  <Input
                    id="montant"
                    type="number"
                    min="0"
                    step="0.01"
                    value={montant}
                    onChange={(e) => setMontant(e.target.value)}
                    placeholder="Montant payé"
                  />
                </div>
              )}

              <Button 
                type="submit" 
                className="w-full" 
                disabled={loading || (debtInfo?.statut_dette === "ALERTE MAX" && type === "livraison")}
              >
                {loading ? "Enregistrement..." : "Enregistrer"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
