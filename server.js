import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import morgan from 'morgan';
import cors from 'cors';

const app = express();

app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

// Modelo de movimentação financeira
const movimentacaoSchema = new mongoose.Schema(
  {
    descricao: {
      type: String,
      required: true,
      trim: true
    },
    tipo: {
      type: String,
      required: true,
      enum: ['receita', 'despesa']
    },
    categoria: {
      type: String,
      required: true,
      trim: true
    },
    valor: {
      type: Number,
      required: true,
      min: 0
    },
    data: {
      type: Date,
      required: true
    }
  },
  {
    collection: 'movimentacoes',
    timestamps: true
  }
);

const Movimentacao = mongoose.model(
  'Movimentacao',
  movimentacaoSchema,
  'movimentacoes'
);

// Rota inicial
app.get('/', (req, res) => {
  res.json({ msg: 'API Gestor Financeiro rodando' });
});

// Criar movimentação
app.post('/movimentacoes', async (req, res) => {
  try {
    const movimentacao = await Movimentacao.create(req.body);
    res.status(201).json(movimentacao);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Listar movimentações com filtros
app.get('/movimentacoes', async (req, res) => {
  try {
    const filtro = {};

    if (req.query.tipo) {
      filtro.tipo = req.query.tipo;
    }

    if (req.query.categoria) {
      filtro.categoria = req.query.categoria;
    }

    if (req.query.dataInicio || req.query.dataFim) {
      filtro.data = {};

      if (req.query.dataInicio) {
        filtro.data.$gte = new Date(req.query.dataInicio);
      }

      if (req.query.dataFim) {
        filtro.data.$lte = new Date(req.query.dataFim);
      }
    }

    const movimentacoes = await Movimentacao.find(filtro).sort({ data: -1 });

    res.json(movimentacoes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Buscar movimentação por ID
app.get('/movimentacoes/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const movimentacao = await Movimentacao.findById(req.params.id);

    if (!movimentacao) {
      return res.status(404).json({ error: 'Movimentação não encontrada' });
    }

    res.json(movimentacao);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Atualizar movimentação inteira
app.put('/movimentacoes/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const movimentacao = await Movimentacao.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true,
        overwrite: true
      }
    );

    if (!movimentacao) {
      return res.status(404).json({ error: 'Movimentação não encontrada' });
    }

    res.json(movimentacao);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Atualizar movimentação parcialmente
app.patch('/movimentacoes/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const movimentacao = await Movimentacao.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    );

    if (!movimentacao) {
      return res.status(404).json({ error: 'Movimentação não encontrada' });
    }

    res.json(movimentacao);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Deletar movimentação
app.delete('/movimentacoes/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const movimentacao = await Movimentacao.findByIdAndDelete(req.params.id);

    if (!movimentacao) {
      return res.status(404).json({ error: 'Movimentação não encontrada' });
    }

    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Calcular saldo
app.get('/saldo', async (req, res) => {
  try {
    const movimentacoes = await Movimentacao.find();

    let totalReceitas = 0;
    let totalDespesas = 0;

    movimentacoes.forEach((mov) => {
      if (mov.tipo === 'receita') {
        totalReceitas += mov.valor;
      }

      if (mov.tipo === 'despesa') {
        totalDespesas += mov.valor;
      }
    });

    const saldo = totalReceitas - totalDespesas;

    res.json({
      totalReceitas,
      totalDespesas,
      saldo
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Diferencial simples: resumo por categoria
app.get('/resumo-categorias', async (req, res) => {
  try {
    const resumo = await Movimentacao.aggregate([
      {
        $group: {
          _id: '$categoria',
          total: { $sum: '$valor' },
          quantidade: { $sum: 1 }
        }
      },
      {
        $sort: { total: -1 }
      }
    ]);

    res.json(resumo);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rota de debug usada apenas durante o desenvolvimento
app.get('/debug', async (req, res) => {
  try {
    const collections = await mongoose.connection.db.listCollections().toArray();

    res.json({
      bancoConectado: mongoose.connection.name,
      collectionUsada: Movimentacao.collection.name,
      collections: collections.map((c) => c.name)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Iniciar servidor
async function iniciarServidor() {
  try {
    console.log('Tentando conectar ao MongoDB...');
    console.log('PORT:', process.env.PORT || 3000);
    console.log('URI existe?', !!process.env.MONGODB_URI);

    await mongoose.connect(process.env.MONGODB_URI, {
      dbName: 'gestor_financeiro',
      serverSelectionTimeoutMS: 10000,
      family: 4
    });

    console.log('Conectado ao MongoDB');
    console.log('Banco conectado:', mongoose.connection.name);
    console.log('Collection usada:', Movimentacao.collection.name);

    app.listen(process.env.PORT || 3000, () => {
      console.log(`Servidor rodando em http://localhost:${process.env.PORT || 3000}`);
    });
  } catch (err) {
    console.log('Erro ao conectar no MongoDB:');
    console.log(err.message);
  }
}

iniciarServidor();
