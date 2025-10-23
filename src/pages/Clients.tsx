import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus } from "lucide-react";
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
  dette_brioches: number;
  dette_galettes: number;
  dette_monetaire: number;
  statut_dette: string;
}

export default function Clients() {
  const [clients, setClients] = useState<ClientWithDebt[]>([]);
  const [newClientName, setNewClientName] = useState("");
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchClients();
  }, []);

  const fetchClients = async () => {
    const { data: clientsData, error: clientsError } = await supabase
      .from("clients")
      .select("id, nom");

    if (clientsError) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Impossible de charger les clients",
      });
      return;
    }

    const clientsWithDebt: ClientWithDebt[] = [];

    for (const client of clientsData || []) {
      const { data: debtData } = await supabase.rpc("calculate_client_debt", {
        client_uuid: client.id,
      });

      if (debtData && debtData.length > 0) {
        clientsWithDebt.push({
          id: client.id,
          nom: client.nom,
          dette_brioches: Number(debtData[0].dette_brioches),
          dette_galettes: Number(debtData[0].dette_galettes),
          dette_monetaire: Number(debtData[0].dette_monetaire),
          statut_dette: debtData[0].statut_dette,
        });
      }
    }

    clientsWithDebt.sort((a, b) => b.dette_monetaire - a.dette_monetaire);
    setClients(clientsWithDebt);
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await supabase.from("clients").insert({ nom: newClientName.trim() });

      if (error) {
        if (error.code === "23505") {
          throw new Error("Un client avec ce nom existe déjà");
        }
        throw error;
      }

      toast({
        title: "Client ajouté",
        description: "Le client a été ajouté avec succès",
      });

      setNewClientName("");
      setDialogOpen(false);
      fetchClients();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: error instanceof Error ? error.message : "Impossible d'ajouter le client",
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
    <Layout userRole="gerant">
      <div className="space-y-6 pb-20">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Fiche Clients</h1>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Nouveau client
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Ajouter un client</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddClient} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="nom">Nom du client</Label>
                  <Input
                    id="nom"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Ex: RABARY"
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Ajout..." : "Ajouter"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="space-y-4">
          {clients.map((client) => (
            <Card key={client.id} className="shadow">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">{client.nom}</CardTitle>
                  {getStatusBadge(client.statut_dette)}
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Brioches dûes</p>
                    <p className="text-xl font-semibold">{client.dette_brioches}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Galettes dûes</p>
                    <p className="text-xl font-semibold">{client.dette_galettes}</p>
                  </div>
                </div>
                <div className="pt-2 border-t">
                  <p className="text-sm text-muted-foreground">Dette totale</p>
                  <p className="text-2xl font-bold text-primary">
                    {client.dette_monetaire.toLocaleString()} Ar
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </Layout>
  );
}
