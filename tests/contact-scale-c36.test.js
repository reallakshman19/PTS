import {solveContactHistoryKernel} from '../src/iso3d/solvers/engine/frame/contactHistory.js';
import {createPrecisionReferenceEngine} from '../src/iso3d/precision-solvers/precisionReferenceEngine.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
import {c36Tests} from './fixtures/contact-scale-c36-tests.mjs';
const precision=createPrecisionReferenceEngine();
c36Tests('PTS-common',solveContactHistoryKernel);
c36Tests('PTS-precision',input=>precision.runSolver('contact-history',input));
c36Tests('PTS-network',payload=>runNetworkSolverJob({method:'contact-history',payload}));
